import type { PromptStep } from '$lib/ai/prompts';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';

export type GenerationErrorCode =
	| 'timeout'
	| 'unauthorized'
	| 'model_not_found'
	| 'unreachable'
	| 'cli_workspace_trust'
	| 'invalid_json'
	| 'schema_invalid'
	| 'aborted'
	| 'rate_limited'
	| 'unknown';

export type GenerationTrace = {
	step: PromptStep;
	promptVersion: string;
	promptHash: string;
	providerId: string;
	latencyMs: number;
	via: 'deterministic' | 'llm' | 'unchanged';
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
};

const GENERATION_ERROR_CODES: readonly GenerationErrorCode[] = [
	'timeout',
	'unauthorized',
	'model_not_found',
	'unreachable',
	'cli_workspace_trust',
	'invalid_json',
	'schema_invalid',
	'aborted',
	'rate_limited',
	'unknown'
];

function isGenerationErrorCode(value: unknown): value is GenerationErrorCode {
	return typeof value === 'string' && (GENERATION_ERROR_CODES as readonly string[]).includes(value);
}

function is429(value: unknown): boolean {
	return value === 429 || value === '429';
}

/**
 * Map a thrown provider/network value onto a stable generation error code.
 * Reads `err.code`, `err.name` (AbortError), and HTTP/status 429; anything else is `unknown`.
 * `invalid_json` on a thrown provider error is remapped to `schema_invalid`
 * (request-body `invalid_json` is set by routes, not this helper).
 */
export function errorCodeFrom(err: unknown): GenerationErrorCode {
	if (err == null || typeof err !== 'object') return 'unknown';

	const rec = err as { code?: unknown; name?: unknown; status?: unknown; message?: unknown };

	if (rec.code === 'invalid_json') return 'schema_invalid';
	if (isGenerationErrorCode(rec.code)) return rec.code;
	// Unexpected string codes (not DOMException's numeric `code`) stay unknown.
	if (typeof rec.code === 'string') return 'unknown';

	if (is429(rec.code) || is429(rec.status) || is429(rec.message)) return 'rate_limited';

	if (rec.name === 'AbortError') return 'aborted';

	return 'unknown';
}
