import type { Application, CompanyFact } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { literalPostingQuotes } from '$lib/job/job-spec';
import {
	anchorPostingRequirements,
	contentFingerprint,
	type AnchoredRequirement,
	retrievalEvidence,
	type RetrievalEvidence
} from '$lib/retrieval/contracts';
import type { FitOrigin } from './fit-map';
import { getFitReview } from './review';

type ApprovalInput = Pick<Application, 'id' | 'job' | 'jobSpec' | 'fitReview' | 'companyFacts'>;
type CandidateReference = Pick<
	RetrievalEvidence,
	'id' | 'revision' | 'field' | 'text' | 'owner'
> & {
	scope: 'candidate';
	section: RetrievalEvidence['source']['ref']['section'];
	document?: RetrievalEvidence['source']['document'];
};
type EmployerReference = Pick<CompanyFact, 'id' | 'claim' | 'sourceType' | 'sourceUrl'> & {
	scope: 'employer';
};
type Decision = {
	fingerprint: string;
	/** Fit terms may be edited labels, not verbatim posting quotes. */
	term: string;
	origin: FitOrigin;
	/** Source section classification, never applicant evidence. */
	posting?: AnchoredRequirement;
} & (
	| { disposition: 'gap'; supports: [] }
	| {
			disposition: 'supported' | 'partial';
			note?: string;
			supports: Array<{ evidenceId: string; quote: string }>;
	  }
);

export type DraftApprovalReceipt = {
	version: 1;
	applicationId: string;
	fingerprint: string;
};
export type DraftApprovalSnapshot = {
	receipt: DraftApprovalReceipt;
	fitFingerprint: string;
	decisions: Decision[];
	candidate: CandidateReference[];
	employer: EmployerReference[];
};
export type DraftApprovalResult =
	| { ok: true; snapshot: DraftApprovalSnapshot }
	| { ok: false; code: 'fit_review_required' | 'unresolved_evidence' };

function employerReferences(facts: CompanyFact[]): EmployerReference[] {
	const counts = new Map<string, number>();
	for (const { id } of facts) counts.set(id, (counts.get(id) ?? 0) + 1);
	return facts
		.filter(
			({ id, status, claim }) =>
				status === 'approved' && id.trim() && claim.trim() && counts.get(id) === 1
		)
		.map(({ id, claim, sourceType, sourceUrl }) => ({
			scope: 'employer' as const,
			id,
			claim,
			sourceType,
			sourceUrl
		}))
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Recompute from the same application and profile the consumer intends to use.
 * This version is an internal receipt for freshness, not authorization or persistence.
 */
export async function buildDraftApproval(
	app: ApprovalInput,
	profile: Profile | null | undefined
): Promise<DraftApprovalResult> {
	const fit = getFitReview(app, profile);
	if (!fit.complete || !fit.fingerprint || !profile) {
		return { ok: false, code: 'fit_review_required' };
	}
	const byPath = new Map<string, RetrievalEvidence>();
	const reviewedPaths = new Set(
		fit.rows.flatMap(({ item, decision }) =>
			decision && decision.disposition !== 'gap' ? item.evidence.map(({ ref }) => ref.path) : []
		)
	);
	for (const evidence of await retrievalEvidence(profile, reviewedPaths)) {
		byPath.set(evidence.source.ref.path, evidence);
		for (const path of evidence.source.duplicatePaths) byPath.set(path, evidence);
	}
	const quotes = literalPostingQuotes(
		app.job.rawText,
		new Set(fit.rows.map(({ item }) => item.term))
	);
	const { requirements } = quotes.length
		? await anchorPostingRequirements({ id: app.id, text: app.job.rawText }, quotes)
		: { requirements: [] };
	const byTerm = new Map(requirements.map((requirement) => [requirement.quote, requirement]));
	const candidate = new Map<string, CandidateReference>();
	const decisions: Decision[] = [];
	for (const { item, fingerprint, decision } of fit.rows) {
		if (!decision) return { ok: false, code: 'fit_review_required' };
		const posting = byTerm.get(item.term);
		const row = {
			fingerprint,
			term: item.term,
			origin: item.origin,
			...(posting ? { posting } : {})
		};
		if (decision.disposition === 'gap') {
			decisions.push({ ...row, disposition: 'gap', supports: [] });
			continue;
		}
		const supports = new Map<string, { evidenceId: string; quote: string }>();
		for (const { ref, quote } of item.evidence) {
			const span = byPath.get(ref.path);
			if (!span || !quote || !span.text.includes(quote)) {
				return { ok: false, code: 'unresolved_evidence' };
			}
			const { id, revision, field, text, owner } = span;
			candidate.set(id, {
				scope: 'candidate',
				id,
				revision,
				field,
				text,
				owner,
				section: ref.section,
				...(span.source.document ? { document: span.source.document } : {})
			});
			supports.set(JSON.stringify([id, quote]), { evidenceId: id, quote });
		}
		if (!supports.size) return { ok: false, code: 'unresolved_evidence' };
		decisions.push({
			...row,
			disposition: decision.disposition,
			note: decision.note,
			supports: [...supports.values()]
		});
	}
	const employer = employerReferences(app.companyFacts);
	const evidence = [...candidate.values()];
	const fingerprint = await contentFingerprint(
		'draft-approval-v1',
		app.id,
		app.job.rawText,
		fit.fingerprint,
		decisions,
		evidence.map(({ id, revision }) => [id, revision]),
		employer
	);
	return {
		ok: true,
		snapshot: {
			receipt: { version: 1, applicationId: app.id, fingerprint },
			fitFingerprint: fit.fingerprint,
			decisions,
			candidate: evidence,
			employer
		}
	};
}

/** Reject replies computed for a different approval. Rebuild the snapshot before calling. */
export function sameDraftApproval(
	previous: DraftApprovalReceipt | null | undefined,
	current: DraftApprovalResult
) {
	return (
		previous != null &&
		current.ok &&
		previous.version === current.snapshot.receipt.version &&
		previous.applicationId === current.snapshot.receipt.applicationId &&
		previous.fingerprint === current.snapshot.receipt.fingerprint
	);
}

/** Convert only the approved employer scope to the existing tailor/briefing input. */
export function draftEmployerFacts(snapshot: DraftApprovalSnapshot): CompanyFact[] {
	return snapshot.employer.map(({ id, claim, sourceType, sourceUrl }) => ({
		id,
		claim,
		sourceType,
		sourceUrl,
		status: 'approved'
	}));
}
