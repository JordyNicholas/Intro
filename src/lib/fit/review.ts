import type { Application, ApplicationFitReview, FitReviewDecision } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { fnv1aHex, normalizePromptText } from '$lib/ai/prompts/hash';
import { profileEvidenceSpans, type EvidenceRef } from '$lib/profile/evidence';
import { resolveApplicationJobSpec } from '$lib/job/application-job-spec';
import { buildFitMap, type FitItem, type FitMapResult } from './fit-map';

type ReviewSource = Pick<Application, 'id' | 'job' | 'jobSpec'>;
type ReviewInput = ReviewSource & Pick<Application, 'fitReview'>;
type FitReviewBasis = Pick<FitReviewState, 'result' | 'rows' | 'staleSpec'> & {
	sourceFingerprint?: string;
};
export type ReviewedRow = {
	item: FitItem;
	fingerprint: string;
	decision?: FitReviewDecision;
};
export type FitReviewState = {
	result: FitMapResult;
	rows: ReviewedRow[];
	fingerprint?: string;
	pending: number;
	complete: boolean;
	staleSpec: boolean;
};

const REVIEW_VERSION = 1;

/** Local freshness only; fingerprints are neither authorization nor authentication. */
function signature(fields: unknown[]) {
	return fnv1aHex(JSON.stringify([REVIEW_VERSION, ...fields]));
}

function comparable(value?: string) {
	return value?.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() ?? '';
}

function ownerOf(profile: Profile | null | undefined, ref: EvidenceRef) {
	const { section, itemIndex } = ref;
	if (itemIndex === undefined) return null;
	if (section !== 'experience' && section !== 'leadership' && section !== 'education') return null;
	const owner = profile?.[section]?.[itemIndex];
	return owner ? [owner.id, owner.start, owner.end] : null;
}

export function allowedDisposition(item: FitItem, decision: FitReviewDecision): boolean {
	if (decision.disposition === 'gap') return true;
	if (decision.disposition === 'supported') return item.status === 'evidenced';
	return (
		item.evidence.length > 0 &&
		typeof decision.note === 'string' &&
		decision.note.trim().length > 0 &&
		decision.note.length <= 500
	);
}

/** Prepare only when the posting or profile changes, not on every decision or draft edit. */
export function prepareFitReview(
	app: ReviewSource,
	profile: Profile | null | undefined
): FitReviewBasis {
	const { spec, stale } = resolveApplicationJobSpec(app.job, app.jobSpec);
	const posting = normalizePromptText(app.job.rawText).trim();
	const titleOnly = comparable(posting) === comparable(app.job.jobTitle);
	const result: FitMapResult =
		stale || !posting || titleOnly
			? { ok: false, code: 'jd_empty' }
			: buildFitMap({ spec, profile, jobText: posting, lang: 'en' });

	if (!result.ok) {
		return { result, rows: [], staleSpec: stale };
	}

	const spans = profileEvidenceSpans(profile);
	const source = new Map(spans.map(({ ref, text }) => [ref.path, [text, ownerOf(profile, ref)]]));
	const jobIdentity = signature([
		app.id,
		app.job.source,
		app.job.url,
		app.job.companyName,
		app.job.jobTitle,
		app.job.location,
		posting
	]);
	const rows = result.map.items.map((item): ReviewedRow => {
		const evidence = item.evidence.map((e) => [
			e.ref.path,
			e.ref.heading,
			e.ref.subheading,
			e.quote,
			e.matchedBy,
			source.get(e.ref.path)
		]);
		const fingerprint = signature([
			jobIdentity,
			result.map.schemaVersion,
			profile?.id,
			item.origin,
			item.term,
			item.status,
			item.evidenceTotal,
			evidence
		]);
		return { item, fingerprint };
	});
	return {
		result,
		rows,
		staleSpec: false,
		sourceFingerprint: signature([
			jobIdentity,
			profile?.id,
			spans.map(({ ref, text }) => [ref.path, text, ownerOf(profile, ref)])
		])
	};
}

export function evaluateFitReview(
	basis: FitReviewBasis,
	review: ApplicationFitReview | undefined
): FitReviewState {
	if (!basis.result.ok) return { ...basis, pending: 0, complete: false };
	const decisions = new Map(review?.decisions.map((d) => [d.fingerprint, d]));
	const rows = basis.rows.map((row) => {
		const decision = decisions.get(row.fingerprint);
		return {
			...row,
			decision: decision && allowedDisposition(row.item, decision) ? decision : undefined
		};
	});
	const pending = rows.filter((row) => !row.decision).length;
	const fingerprint = signature([
		basis.sourceFingerprint,
		rows.map(({ fingerprint, decision }) => [fingerprint, decision?.disposition, decision?.note])
	]);
	return {
		result: basis.result,
		rows,
		fingerprint,
		pending,
		staleSpec: false,
		complete: rows.length > 0 && pending === 0 && fingerprint === review?.completedFingerprint
	};
}

/** Generation boundaries recompute from their actual inputs. */
export function getFitReview(
	app: ReviewInput,
	profile: Profile | null | undefined
): FitReviewState {
	return evaluateFitReview(prepareFitReview(app, profile), app.fitReview);
}

export function decideFitRow(
	state: FitReviewState,
	fingerprint: string,
	disposition: FitReviewDecision['disposition'] | '',
	note = ''
): ApplicationFitReview | undefined {
	const row = state.rows.find((row) => row.fingerprint === fingerprint);
	if (!row) return;
	const decision = disposition
		? { fingerprint, disposition, note: disposition === 'partial' ? note.trim() : undefined }
		: undefined;
	if (decision && !allowedDisposition(row.item, decision)) return;
	return {
		decisions: state.rows.flatMap((entry) => {
			const next = entry === row ? decision : entry.decision;
			return next ? [next] : [];
		})
	};
}

export function completeFitReview(state: FitReviewState): ApplicationFitReview | undefined {
	if (!state.fingerprint || !state.rows.length || state.pending) return;
	return {
		decisions: state.rows.flatMap(({ decision }) => (decision ? [decision] : [])),
		completedFingerprint: state.fingerprint
	};
}
