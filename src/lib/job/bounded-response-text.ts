export class ResponseTooLargeError extends Error {}

/** Count decoded response-body bytes; Content-Length is not authoritative. */
export async function boundedResponseText(
	response: Response,
	maxBytes: number,
	signal: AbortSignal
): Promise<string> {
	signal.throwIfAborted();
	if (!response.body) return '';
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	const parts: string[] = [];
	let bytes = 0;
	let finished = false;
	const cancel = () => {
		void reader.cancel().catch(() => undefined);
	};
	signal.addEventListener('abort', cancel, { once: true });
	try {
		while (true) {
			const chunk = await reader.read();
			signal.throwIfAborted();
			if (chunk.done) {
				finished = true;
				parts.push(decoder.decode());
				return parts.join('');
			}
			bytes += chunk.value.byteLength;
			if (bytes > maxBytes) throw new ResponseTooLargeError();
			if (chunk.value.byteLength) parts.push(decoder.decode(chunk.value, { stream: true }));
		}
	} finally {
		signal.removeEventListener('abort', cancel);
		if (!finished) cancel();
		reader.releaseLock();
	}
}
