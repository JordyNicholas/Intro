import type { DraftApprovalSnapshot } from './draft-approval';

type CandidateReference = DraftApprovalSnapshot['candidate'][number];

/** An offline selection of an exact passage, not an authorization or a paraphrase check. */
export type CandidateSelection = {
	decisionFingerprint: string;
	evidenceId: string;
	evidenceRevision: string;
	section: CandidateReference['section'];
	ownerId: string | null;
	text: string;
};

export type CandidateSelectionResult =
	| { kind: 'approved'; reference: CandidateReference }
	| { kind: 'review_only' }
	| { kind: 'rejected' };

/**
 * Against a freshly built snapshot, select only whole, literal passages for the
 * same requirement and owner. Do not assemble sentences from match fragments,
 * treat employer facts as candidate evidence, or infer a fact from a review note.
 * Even an exact partial passage cannot be accepted automatically: the note may
 * narrow what it supports. The calling renderer owns placement and fallback.
 */
export function validateCandidateSelection(
	snapshot: DraftApprovalSnapshot,
	selection: CandidateSelection
): CandidateSelectionResult {
	const decision = snapshot.decisions.find(
		(row) => row.fingerprint === selection.decisionFingerprint
	);
	if (
		!decision ||
		decision.disposition === 'gap' ||
		!decision.supports.some(({ evidenceId }) => evidenceId === selection.evidenceId)
	) {
		return { kind: 'rejected' };
	}

	const reference = snapshot.candidate.find(({ id }) => id === selection.evidenceId);
	if (
		!reference ||
		reference.revision !== selection.evidenceRevision ||
		reference.section !== selection.section ||
		(reference.owner?.id ?? null) !== selection.ownerId ||
		reference.text !== selection.text
	) {
		return { kind: 'rejected' };
	}

	return decision.disposition === 'partial'
		? { kind: 'review_only' }
		: { kind: 'approved', reference };
}
