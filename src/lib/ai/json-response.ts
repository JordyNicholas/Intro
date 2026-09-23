/** Shared helpers for LLM adapters — never log secrets. */

export function extractJson(text: string): unknown {
	const trimmed = text.trim();
	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
	const candidate = fenced?.[1]?.trim() ?? trimmed;
	const start = candidate.indexOf('{');
	const end = candidate.lastIndexOf('}');
	if (start === -1 || end === -1 || end < start) {
		throw Object.assign(new Error('Model response did not contain JSON.'), {
			code: 'invalid_json',
			rawText: trimmed
		});
	}
	try {
		return JSON.parse(candidate.slice(start, end + 1));
	} catch {
		throw Object.assign(new Error('Model response was not valid JSON.'), {
			code: 'invalid_json',
			rawText: trimmed
		});
	}
}

export function mapHttpError(
	status: number,
	body: string,
	providerLabel: string
): Error & { code: string } {
	if (status === 401 || status === 403) {
		return Object.assign(new Error('Unauthorized — check your API key.'), {
			code: 'unauthorized'
		});
	}
	if (status === 404) {
		return Object.assign(
			new Error(
				`Model not found (${providerLabel}). Check the model id, or list models for your key.`
			),
			{ code: 'model_not_found' }
		);
	}
	return Object.assign(
		new Error(`${providerLabel} request failed (${status}): ${body.slice(0, 200)}`),
		{ code: 'unreachable' }
	);
}

export function withTimeout<T>(
	timeoutMs: number,
	run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	return run(controller.signal)
		.catch((error) => {
			if (error instanceof Error && error.name === 'AbortError') {
				throw Object.assign(new Error(`Timed out after ${timeoutMs}ms.`), {
					code: 'timeout'
				});
			}
			throw error;
		})
		.finally(() => clearTimeout(timer));
}
