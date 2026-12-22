/** Shared helpers for LLM adapters — never log secrets. */
import { redactProviderSecret } from './provider-http';

export function extractJson(text: string, secret?: string): unknown {
	const trimmed = text.trim();
	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
	const candidate = fenced?.[1]?.trim() ?? trimmed;
	const start = candidate.indexOf('{');
	const end = candidate.lastIndexOf('}');
	if (start === -1 || end === -1 || end < start) {
		throw Object.assign(new Error('Model response did not contain JSON.'), {
			code: 'schema_invalid',
			rawText: redactProviderSecret(trimmed, secret)
		});
	}
	try {
		return JSON.parse(candidate.slice(start, end + 1));
	} catch {
		throw Object.assign(new Error('Model response was not valid JSON.'), {
			code: 'schema_invalid',
			rawText: redactProviderSecret(trimmed, secret)
		});
	}
}

/** HTTP status codes mapped by LLM adapters (completeJson). */
export type LlmHttpErrorCode = 'unauthorized' | 'model_not_found' | 'rate_limited' | 'unreachable';

function httpError(message: string, code: LlmHttpErrorCode): Error & { code: LlmHttpErrorCode } {
	return Object.assign(new Error(message), { code });
}

export function mapHttpError(
	status: number,
	providerLabel: string
): Error & { code: LlmHttpErrorCode } {
	if (status === 401 || status === 403) {
		return httpError('Unauthorized — check your API key.', 'unauthorized');
	}
	if (status === 404) {
		return httpError(
			`Model not found (${providerLabel}). Check the model id, or list models for your key.`,
			'model_not_found'
		);
	}
	if (status === 429) {
		return httpError(
			`${providerLabel} request failed (429): Check rate limits or retry later.`,
			'rate_limited'
		);
	}
	return httpError(
		`${providerLabel} request failed (${status}): Check the provider connection.`,
		'unreachable'
	);
}

export function withTimeout<T>(
	timeoutMs: number,
	run: (signal: AbortSignal) => Promise<T>,
	external?: AbortSignal
): Promise<T> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	const onExternalAbort = () => controller.abort();
	if (external) {
		if (external.aborted) controller.abort();
		else external.addEventListener('abort', onExternalAbort, { once: true });
	}
	return run(controller.signal)
		.catch((error) => {
			if (error instanceof Error && error.name === 'AbortError') {
				if (external?.aborted) {
					throw Object.assign(new Error('The operation was aborted.'), {
						name: 'AbortError',
						code: 'aborted'
					});
				}
				throw Object.assign(new Error(`Timed out after ${timeoutMs}ms.`), {
					code: 'timeout'
				});
			}
			throw error;
		})
		.finally(() => {
			clearTimeout(timer);
			external?.removeEventListener('abort', onExternalAbort);
		});
}
