import { PROVIDERS_BY_KIND, type AiConnection } from '$lib/domain/ai-connection';
import type { TailorFallbackReason } from './fallback-reason';
import type { GenerationErrorCode, GenerationTrace } from './generation-trace';

/** Manual is an explicit user choice, never an implicit provider downgrade. */
export function isExplicitManualConnection(connection: AiConnection | null): boolean {
	return (
		connection?.kind === 'manual' &&
		connection.status === 'manual' &&
		connection.provider === 'manual'
	);
}

/** Test-only and unknown adapter ids cannot qualify as production AI. */
export function isReadyTailoringConnection(
	connection: AiConnection | null
): connection is AiConnection {
	return Boolean(
		connection &&
		connection.status === 'ready' &&
		connection.kind !== 'manual' &&
		Object.hasOwn(PROVIDERS_BY_KIND, connection.kind) &&
		PROVIDERS_BY_KIND[connection.kind].some(({ id }) => id === connection.provider)
	);
}

export function providerRequiredResponse() {
	return Response.json(
		{
			ok: false,
			code: 'ai_provider_required',
			message:
				'Connect and verify an AI provider before tailoring. Your saved draft was not changed.'
		},
		{ status: 409 }
	);
}

/** Failure metadata is useful; the rejected deterministic HTML and source data are not. */
export function rejectedDraftResponse(result: {
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
	trace?: GenerationTrace;
}) {
	return Response.json(
		{
			ok: false,
			code: 'ai_draft_not_generated',
			message: 'AI did not produce an accepted draft. Your saved draft was not changed.',
			fallbackReason: result.fallbackReason,
			errorCode: result.errorCode,
			trace: result.trace
		},
		{ status: 422 }
	);
}
