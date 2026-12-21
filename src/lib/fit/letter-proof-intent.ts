import * as v from 'valibot';
import { validateCandidateSelection, type CandidateSelection } from './candidate-selection';
import type { DraftApprovalSnapshot } from './draft-approval';

const ID = v.pipe(v.string(), v.nonEmpty());
const LetterProofIntentSchema = v.strictObject({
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
type CandidateReference = DraftApprovalSnapshot['candidate'][number];

type LetterProofResolution =
	{ kind: 'letter-proof'; reference: CandidateReference } | { kind: 'rejected' };

/** A separate, explicit choice for a literal partial accomplishment. This is
 * local intent, not authentication, a Fit decision, or a provider-written plan.
 * Call only from the user's proof review, using the current completed Fit snapshot. */
export function recordLetterProofIntent(
	snapshot: DraftApprovalSnapshot,
	selection: CandidateSelection
): LetterProofIntent | null {
	if (
		!selection.ownerId ||
		selection.section !== 'experience' ||
		validateCandidateSelection(snapshot, selection).kind !== 'review_only'
	)
		return null;
	const reference = snapshot.candidate.find(({ id }) => id === selection.evidenceId);
	if (reference?.field !== 'bullets') return null;
	return {
		version: 1,
		purpose: 'letter-proof',
		applicationId: snapshot.receipt.applicationId,
		draftFingerprint: snapshot.receipt.fingerprint,
		decisionFingerprint: selection.decisionFingerprint,
		evidenceId: selection.evidenceId,
		evidenceRevision: selection.evidenceRevision,
		ownerId: selection.ownerId
	};
}

/** Resolve only the exact reviewed source for the letter; never synthesize a
 * sentence from the row's requirement or its review note. The caller supplies
 * a freshly rebuilt snapshot, not a cached one or one supplied by a provider. */
export function resolveLetterProofIntent(
	snapshot: DraftApprovalSnapshot,
	value: unknown
): LetterProofResolution {
	const parsed = v.safeParse(LetterProofIntentSchema, value, { abortEarly: true });
	if (!parsed.success) return { kind: 'rejected' };
	const intent = parsed.output;
	if (
		intent.applicationId !== snapshot.receipt.applicationId ||
		intent.draftFingerprint !== snapshot.receipt.fingerprint
	)
		return { kind: 'rejected' };
	const reference = snapshot.candidate.find(({ id }) => id === intent.evidenceId);
	if (reference?.section !== 'experience' || reference.field !== 'bullets')
		return { kind: 'rejected' };

	const outcome = validateCandidateSelection(snapshot, {
		decisionFingerprint: intent.decisionFingerprint,
		evidenceId: intent.evidenceId,
		evidenceRevision: intent.evidenceRevision,
		section: 'experience',
		ownerId: intent.ownerId,
		text: reference.text
	});
	return outcome.kind === 'review_only'
		? { kind: 'letter-proof', reference }
		: { kind: 'rejected' };
}
