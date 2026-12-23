import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { parseTailorCvLlm } from '$lib/cv/tailor-schema';
import recorded from '$lib/eval/held-out/cv-writing-7b-recorded.json';
import { completeWithSchemaRepair } from './schema-repair';
import { withJsonRepair } from './with-json-repair';
import { createOpenAiProvider } from './openai-compatible';

const input: CompleteJsonInput = {
	messages: [{ role: 'user', content: 'fixture' }],
	schema: { type: 'object' }
};
const invalid = () => Object.assign(new Error('invalid JSON'), { code: 'schema_invalid' });

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('one provider budget for both repair layers', () => {
	it.each(['unguided', 'guided'] as const)(
		'bounds recorded Brazilian CV schema repair (%s)',
		async (mode) => {
			const row = recorded.rows.find((r) => r.example === 'br-estrategico' && r.mode === mode)!;
			expect(row.requests).toHaveLength(2);
			expect(row.durationMs).toBeGreaterThan(60_000);
			let now = 0;
			vi.spyOn(performance, 'now').mockImplementation(() => now);
			const attempts: number[] = [];
			const provider: LlmProvider = {
				id: 'recorded-synthetic-response',
				async completeJson<T>(req: CompleteJsonInput) {
					const reply = row.requests[attempts.length]!;
					attempts.push(req.timeoutMs!);
					now += reply.durationMs!;
					if (!('raw' in reply)) {
						expect(reply.error).toBe('Error: Model response was not valid JSON.');
						throw invalid();
					}
					return reply.raw as T;
				}
			};
			const wrapped = withJsonRepair(provider);
			await expect(
				completeWithSchemaRepair(wrapped, { ...input, timeoutMs: 60_000 }, parseTailorCvLlm)
			).rejects.toMatchObject({ code: 'timeout' });
			expect(attempts).toEqual([60_000, 60_000 - row.requests[0]!.durationMs!]);
		}
	);

	it('uses the adapter default and only the remaining time for transport JSON repair', async () => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const calls = vi.fn(async (req: CompleteJsonInput) => {
			if (req.timeoutMs === 30_000) {
				now += 21_000;
				throw invalid();
			}
			return { reviewed: true };
		});
		const provider = withJsonRepair({
			id: 'fixture',
			defaultTimeoutMs: 30_000,
			completeJson: calls as LlmProvider['completeJson']
		});
		expect(await provider.completeJson(input)).toEqual({ reviewed: true });
		expect(calls.mock.calls.map(([req]) => req.timeoutMs)).toEqual([30_000, 9_000]);
	});

	it.each(['schema', 'transport'] as const)(
		'never repairs a response after the deadline or cancellation (%s)',
		async (kind) => {
			for (const expired of [true, false]) {
				let now = 0;
				vi.spyOn(performance, 'now').mockImplementation(() => now);
				const abort = new AbortController();
				const completeJson = vi.fn(async () => {
					if (expired) now = 60_001;
					else abort.abort();
					throw invalid();
				});
				const provider = withJsonRepair({ id: 'fixture', completeJson });
				const args = { ...input, timeoutMs: 60_000, signal: abort.signal };
				await expect(
					kind === 'schema'
						? completeWithSchemaRepair(provider, args, () => ({ ok: false, message: 'bad' }))
						: provider.completeJson(args)
				).rejects.toMatchObject({ code: expired ? 'timeout' : 'aborted' });
				expect(completeJson).toHaveBeenCalledTimes(1);
			}
		}
	);

	it('rejects a late valid reply instead of delivering it', async () => {
		let now = 0;
		vi.spyOn(performance, 'now').mockImplementation(() => now);
		const completeJson = vi.fn(async () => {
			now = 101;
			return { valid: true };
		});
		await expect(
			withJsonRepair({
				id: 'fixture',
				completeJson: completeJson as LlmProvider['completeJson']
			}).completeJson({ ...input, timeoutMs: 100 })
		).rejects.toMatchObject({ code: 'timeout' });
		expect(completeJson).toHaveBeenCalledTimes(1);
	});

	it('enforces remaining timeout through the real OpenAI-compatible HTTP adapter', async () => {
		let calls = 0;
		const timers = new Set<ReturnType<typeof setTimeout>>();
		const server = createServer(async (request, response) => {
			for await (const _ of request) {
				/* synthetic body */
			}
			const index = ++calls;
			const timer = setTimeout(
				() => {
					timers.delete(timer);
					if (!response.destroyed) {
						response.writeHead(200, { 'content-type': 'application/json' });
						response.end(
							JSON.stringify({
								choices: [
									{ message: { content: index === 1 ? '{"invalid":true}' : '{"valid":true}' } }
								]
							})
						);
					}
				},
				index === 1 ? 250 : 650
			);
			timers.add(timer);
		});
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
		const address = server.address();
		if (!address || typeof address === 'string') throw new Error('Expected local TCP port');
		const provider = withJsonRepair(
			createOpenAiProvider({
				baseUrl: `http://127.0.0.1:${address.port}`,
				model: 'fixture',
				apiKey: 'not-a-real-key'
			})
		);
		try {
			// A reset budget would accept the second 650 ms reply; a shared
			// 750 ms budget must time out after the first 250 ms response.
			await expect(
				completeWithSchemaRepair(provider, { ...input, timeoutMs: 750 }, (raw) =>
					raw && typeof raw === 'object' && 'valid' in raw
						? { ok: true, value: raw }
						: { ok: false, message: 'bad' }
				)
			).rejects.toMatchObject({ code: 'timeout' });
			expect(calls).toBe(2);
		} finally {
			for (const timer of timers) clearTimeout(timer);
			server.closeAllConnections();
			server.close();
		}
	});
});
