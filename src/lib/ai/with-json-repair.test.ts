import { describe, expect, it, vi } from 'vitest';
import type { LlmProvider } from '$lib/domain/ai-connection';
import { withJsonRepair } from './with-json-repair';

describe('withJsonRepair', () => {
	it('returns first success without retry', async () => {
		const completeJson = vi.fn().mockResolvedValue({ ok: true });
		const provider: LlmProvider = { id: 'test', completeJson };
		const wrapped = withJsonRepair(provider);
		const result = await wrapped.completeJson<{ ok: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object' }
		});
		expect(result.ok).toBe(true);
		expect(completeJson).toHaveBeenCalledTimes(1);
	});

	it('retries once on schema_invalid and returns repair result', async () => {
		const bad = Object.assign(new Error('bad json'), {
			code: 'schema_invalid',
			rawText: '{not json'
		});
		const completeJson = vi
			.fn()
			.mockRejectedValueOnce(bad)
			.mockResolvedValueOnce({ ok: true, repaired: true });
		const provider: LlmProvider = { id: 'test', completeJson };
		const wrapped = withJsonRepair(provider);
		const result = await wrapped.completeJson<{ ok: boolean; repaired?: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object' }
		});
		expect(result.repaired).toBe(true);
		expect(completeJson).toHaveBeenCalledTimes(2);
		const second = completeJson.mock.calls[1][0] as {
			messages: { role: string; content: string }[];
		};
		expect(second.messages.at(-1)?.content).toContain('not valid JSON');
		expect(second.messages.at(-1)?.content).toContain('{not json');
	});

	it('does not retry when skipRepair is set', async () => {
		const completeJson = vi
			.fn()
			.mockRejectedValue(Object.assign(new Error('bad json'), { code: 'schema_invalid' }));
		const provider: LlmProvider = { id: 'test', completeJson };
		const wrapped = withJsonRepair(provider);
		await expect(
			wrapped.completeJson({
				messages: [{ role: 'user', content: 'ping' }],
				schema: { type: 'object' },
				skipRepair: true
			})
		).rejects.toMatchObject({ code: 'schema_invalid' });
		expect(completeJson).toHaveBeenCalledTimes(1);
	});

	it('does not retry non-json errors', async () => {
		const completeJson = vi
			.fn()
			.mockRejectedValue(Object.assign(new Error('down'), { code: 'unreachable' }));
		const provider: LlmProvider = { id: 'test', completeJson };
		const wrapped = withJsonRepair(provider);
		await expect(
			wrapped.completeJson({
				messages: [{ role: 'user', content: 'ping' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'unreachable' });
		expect(completeJson).toHaveBeenCalledTimes(1);
	});
});
