import { afterEach, expect, it, vi } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { completeTailorLetterOutput, parseTailorLetterOutput } from './tailor-output';

afterEach(() => vi.useRealTimers());

const input: CompleteJsonInput = { messages: [], schema: {}, timeoutMs: 100 };

it('trims accepted paragraphs but rejects empty ones', () => {
	expect(parseTailorLetterOutput({ paragraphs: [' A paragraph. '] })).toEqual({
		ok: true,
		value: { paragraphs: ['A paragraph.'] }
	});
	expect(parseTailorLetterOutput({ paragraphs: ['   '] }).ok).toBe(false);
});

it('uses only the remaining deadline when it repairs malformed output', async () => {
	vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
	const attempts: (number | undefined)[] = [];
	const provider: LlmProvider = {
		id: 'test',
		async completeJson<T>({ timeoutMs, signal }: CompleteJsonInput) {
			attempts.push(timeoutMs);
			if (attempts.length === 1) {
				await new Promise<void>((resolve) => setTimeout(resolve, 70));
				return { paragraphs: [42] } as T;
			}
			return new Promise<T>((_, reject) => {
				signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
			});
		}
	};
	const outcome = expect(completeTailorLetterOutput(provider, input)).rejects.toMatchObject({
		code: 'timeout'
	});
	await vi.advanceTimersByTimeAsync(100);
	await outcome;
	expect(attempts).toEqual([100, 30]);
});

it('does not repair or accept late output after caller cancellation', async () => {
	const abort = new AbortController();
	let calls = 0;
	const provider: LlmProvider = {
		id: 'test',
		async completeJson<T>() {
			calls++;
			abort.abort();
			return { paragraphs: ['A paragraph.'] } as T;
		}
	};
	await expect(
		completeTailorLetterOutput(provider, { ...input, signal: abort.signal })
	).rejects.toMatchObject({
		code: 'aborted'
	});
	expect(calls).toBe(1);
});
