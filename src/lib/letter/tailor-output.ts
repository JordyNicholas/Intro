import * as v from 'valibot';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { withTimeout } from '$lib/ai/json-response';
import { completeWithSchemaRepair, type SchemaParseResult } from '$lib/ai/schema-repair';

export const LETTER_RESPONSE_MAX_PARAGRAPHS = 8;
export const LETTER_RESPONSE_MAX_PARAGRAPH_LENGTH = 1_200;
const LETTER_RESPONSE_TIMEOUT = 45_000;

export const LETTER_RESPONSE_MAX_PROOF_PICKS = 2;
const Paragraphs = v.pipe(
	v.array(
		v.pipe(v.string(), v.maxLength(LETTER_RESPONSE_MAX_PARAGRAPH_LENGTH), v.trim(), v.nonEmpty())
	),
	v.minLength(1),
	v.maxLength(LETTER_RESPONSE_MAX_PARAGRAPHS)
);
const TailorLetterOutputSchema = v.union([
	v.strictObject({ paragraphs: Paragraphs }),
	v.strictObject({
		proofOrder: v.pipe(
			v.array(v.pipe(v.number(), v.integer())),
			v.maxLength(LETTER_RESPONSE_MAX_PROOF_PICKS)
		),
		paragraphs: v.optional(Paragraphs)
	})
]);

export function parseTailorLetterOutput(
	raw: unknown
): SchemaParseResult<v.InferOutput<typeof TailorLetterOutputSchema>> {
	const parsed = v.safeParse(TailorLetterOutputSchema, raw, { abortEarly: true });
	return parsed.success
		? { ok: true, value: parsed.output }
		: {
				ok: false,
				message:
					'Return bounded paragraphs, or proofOrder with offered numbers when proof choices are provided.'
			};
}

export function completeTailorLetterOutput(provider: LlmProvider, input: CompleteJsonInput) {
	const timeout = input.timeoutMs ?? LETTER_RESPONSE_TIMEOUT;
	return withTimeout(
		timeout,
		(signal) => {
			const deadline = performance.now() + timeout;
			const boundedProvider: LlmProvider = {
				id: provider.id,
				async completeJson<T>(request: CompleteJsonInput): Promise<T> {
					signal.throwIfAborted();
					const remaining = Math.ceil(deadline - performance.now());
					if (remaining <= 0)
						throw new DOMException('Letter response deadline elapsed.', 'AbortError');
					// Some adapters also use timeoutMs for their native operation.
					try {
						const reply = await provider.completeJson<T>({
							...request,
							signal,
							timeoutMs: remaining
						});
						signal.throwIfAborted();
						return reply;
					} catch (error) {
						signal.throwIfAborted();
						if (error instanceof Error && error.name === 'AbortError') {
							// A provider can cancel on its own before our deadline.
							throw Object.assign(new Error('The provider aborted the request.'), {
								code: 'aborted'
							});
						}
						throw error;
					}
				}
			};
			return completeWithSchemaRepair(
				boundedProvider,
				{ ...input, signal },
				parseTailorLetterOutput
			);
		},
		input.signal
	);
}
