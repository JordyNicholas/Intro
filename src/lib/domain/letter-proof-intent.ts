import * as v from 'valibot';

const ID = v.pipe(v.string(), v.nonEmpty());
export const LetterProofIntentSchema = v.strictObject({
	version: v.literal(1),
	purpose: v.literal('letter-proof'),
	applicationId: ID,
	draftFingerprint: ID,
	decisionFingerprint: ID,
	evidenceId: ID,
	evidenceRevision: ID,
	ownerId: ID
});

export type LetterProofIntent = v.InferOutput<typeof LetterProofIntentSchema>;
/** Preserve a corrupted stored choice as null, not an ordinary no-choice draft. */
export const StoredLetterProofIntentSchema = v.optional(
	v.fallback(v.nullable(LetterProofIntentSchema), null)
);

export function sameLetterProofIntent(a: unknown, b: unknown): boolean {
	if (a === undefined || a === null || b === undefined || b === null) return a === b;
	const first = v.safeParse(LetterProofIntentSchema, a);
	const second = v.safeParse(LetterProofIntentSchema, b);
	return (
		first.success &&
		second.success &&
		JSON.stringify(first.output) === JSON.stringify(second.output)
	);
}
