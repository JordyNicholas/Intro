import { describe, expect, it, vi } from 'vitest';
import { boundedResponseText, ResponseTooLargeError } from './bounded-response-text';

describe('boundedResponseText', () => {
	it('preserves UTF-8 across stream chunks and accepts exactly the configured byte limit', async () => {
		const text = 'Vaga em São Paulo';
		const bytes = new TextEncoder().encode(text);
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
				controller.close();
			}
		});
		expect(
			await boundedResponseText(new Response(body), bytes.length, new AbortController().signal)
		).toBe(text);
	});

	it('stops reading and cancels a stream that exceeds the configured byte limit', async () => {
		const cancel = vi.fn();
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode('São Paulo'));
			},
			cancel
		});
		await expect(
			boundedResponseText(new Response(body), 4, new AbortController().signal)
		).rejects.toBeInstanceOf(ResponseTooLargeError);
		expect(cancel).toHaveBeenCalledOnce();
		expect(body.locked).toBe(false);
	});
});
