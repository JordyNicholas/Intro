import * as v from 'valibot';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type { Profile } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';
import {
	MAX_RELEVANCE_CANDIDATES,
	MAX_RELEVANCE_CONTEXT_BYTES,
	RELEVANCE_JUDGMENTS,
	type RelevanceReviewContext
} from '$lib/ai/prompts/review_relevance';
import { buildFitMap, type FitLang, type FitStatus } from '$lib/fit/fit-map';
import {
	anchorPostingRequirements,
	contentFingerprint,
	retrievalEvidence,
	type AnchoredRequirement,
	type RetrievalEvidence
} from './contracts';

export type Nomination = {
	evidenceId: string;
	revision: string;
	ownerId: string;
};

/** Offline pilot input. The caller supplies the current reviewed profile and
 * a review revision that changes when the application/review state changes. */
export type RelevanceReviewInput = {
	applicationId: string;
	reviewRevision: string;
	profile: Profile;
	lang: FitLang;
	posting: { id: string; text: string };
	requirement: AnchoredRequirement;
	nominations: readonly Nomination[];
};

type Offered = Nomination & {
	number: number;
	passage: string;
};
type Judgment = (typeof RELEVANCE_JUDGMENTS)[number];

const Reply = v.strictObject({
	judgments: v.pipe(
		v.array(
			v.strictObject({
				number: v.pipe(
					v.number(),
					v.integer(),
					v.minValue(1),
					v.maxValue(MAX_RELEVANCE_CANDIDATES)
				),
				judgment: v.picklist(RELEVANCE_JUDGMENTS)
			})
		),
		v.minLength(1),
		v.maxLength(MAX_RELEVANCE_CANDIDATES)
	)
});

type Prepared = {
	receipt: string;
	context: RelevanceReviewContext;
	offers: Offered[];
	lexical: { status: FitStatus; evidenceIds: string[]; revisions: string[] };
};

export type RelevanceReviewResult =
	| { kind: 'rejected' | 'stale' | 'unavailable' | 'cancelled' }
	| {
			kind: 'complete';
			receipt: string;
			lexical: Prepared['lexical'];
			judgments: Array<Offered & { judgment: Judgment }>;
			/** Only nominations for human review, never a Fit decision or Draft source. */
			reviewOnly: Array<Offered & { kind: 'review_only' }>;
	  };

function roleOwnedBullet(item: RetrievalEvidence) {
	return (
		!!item.owner?.id &&
		!!item.owner.heading &&
		item.field === 'bullets' &&
		(item.source.ref.section === 'experience' || item.source.ref.section === 'leadership') &&
		item.source.ref.subIndex !== undefined
	);
}

function containsContact(text: string, profile: Profile): boolean {
	const phone = (profile.identity.phone ?? '').replace(/\D/g, '');
	const email = profile.identity.email?.trim().toLowerCase();
	// Block obvious contact strings inside an otherwise role-owned field as well.
	// This is a conservative filter, not a general PII recognizer.
	return (
		/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/u.test(text) ||
		(!!email && text.toLowerCase().includes(email)) ||
		(phone.length >= 7 && text.replace(/\D/g, '').includes(phone))
	);
}

export async function prepareRelevanceReview(
	input: RelevanceReviewInput
): Promise<Prepared | null> {
	const { applicationId, reviewRevision, profile, lang, posting, requirement, nominations } = input;
	if (
		!applicationId.trim() ||
		!reviewRevision.trim() ||
		!profile.id.trim() ||
		!nominations.length ||
		nominations.length > MAX_RELEVANCE_CANDIDATES ||
		requirement.source.kind !== 'posting' ||
		requirement.priority === 'context' ||
		new Set(nominations.map((n) => n.evidenceId)).size !== nominations.length
	)
		return null;

	const anchors = await anchorPostingRequirements(
		posting,
		requirement.ranges.map((range) => ({
			...range,
			quote: requirement.quote,
			priority: requirement.priority
		}))
	);
	const current = anchors.requirements[0];
	// Verify against canonical current source, not a nomination-provided quote.
	if (
		anchors.rejected.length ||
		anchors.requirements.length !== 1 ||
		!current ||
		current.id !== requirement.id ||
		current.source.id !== requirement.source.id ||
		current.source.revision !== requirement.source.revision ||
		JSON.stringify(current.ranges) !== JSON.stringify(requirement.ranges)
	)
		return null;
	if (containsContact(current.quote, profile)) return null;

	const evidence = await retrievalEvidence(profile);
	const offers: Offered[] = [];
	const candidates: RelevanceReviewContext['candidates'] = [];
	for (const nomination of nominations) {
		const item = evidence.find(({ id }) => id === nomination.evidenceId);
		if (
			!item ||
			!roleOwnedBullet(item) ||
			item.revision !== nomination.revision ||
			item.owner!.id !== nomination.ownerId ||
			containsContact(item.text, profile) ||
			containsContact(item.owner!.heading!, profile)
		)
			return null;
		const number = offers.length + 1;
		offers.push({
			number,
			evidenceId: item.id,
			revision: item.revision,
			ownerId: item.owner!.id,
			passage: item.text
		});
		candidates.push({ number, role: item.owner!.heading!, passage: item.text });
	}
	const context: RelevanceReviewContext = {
		requirement: { quote: current.quote, priority: requirement.priority },
		candidates
	};
	if (new TextEncoder().encode(JSON.stringify(context)).length > MAX_RELEVANCE_CONTEXT_BYTES)
		return null;

	const fit = buildFitMap({
		profile,
		lang,
		spec: {
			mustHave: requirement.priority === 'required' ? [requirement.quote] : [],
			keywords: requirement.priority === 'preferred' ? [requirement.quote] : []
		}
	});
	if (!fit.ok || fit.map.items.length !== 1) return null;
	const item = fit.map.items[0]!;
	const lexicalRefs = item.evidence.map(({ ref }) =>
		evidence.find(
			({ source }) => source.ref.path === ref.path || source.duplicatePaths.includes(ref.path)
		)
	);
	if (lexicalRefs.some((item) => !item)) return null;
	const unique = [...new Map(lexicalRefs.map((item) => [item!.id, item!])).values()];
	const lexical = {
		status: item.status,
		evidenceIds: unique.map((item) => item.id),
		revisions: unique.map((item) => item.revision)
	};

	const receipt = await contentFingerprint(
		'relevance-review-v1',
		applicationId,
		reviewRevision,
		profile.id,
		lang,
		current,
		offers,
		lexical
	);
	return { receipt, context, offers, lexical };
}

/** Offline provider trial only. Rebuild from current inputs after the reply;
 * incomplete or untrusted result cannot alter the lexical baseline. */
export async function runRelevanceReview(
	input: RelevanceReviewInput,
	provider: LlmProvider | null,
	readCurrent: () => RelevanceReviewInput | null | Promise<RelevanceReviewInput | null>,
	signal?: AbortSignal
): Promise<RelevanceReviewResult> {
	if (signal?.aborted) return { kind: 'cancelled' };
	if (!provider) return { kind: 'unavailable' };
	let prepared: Prepared | null;
	try {
		prepared = await prepareRelevanceReview(input);
	} catch {
		return { kind: 'rejected' };
	}
	if (!prepared) return { kind: 'rejected' };
	if (signal?.aborted) return { kind: 'cancelled' };
	// Verify the caller's current run before sending even the bounded menu.
	const expectedReceipt = prepared.receipt;
	const stillCurrent = async () => {
		try {
			const current = await readCurrent();
			return !!current && (await prepareRelevanceReview(current))?.receipt === expectedReceipt;
		} catch {
			return false;
		}
	};
	if (!(await stillCurrent())) return { kind: 'stale' };
	if (signal?.aborted) return { kind: 'cancelled' };

	const built = buildPrompt('review_relevance', prepared.context);
	let raw: unknown;
	try {
		raw = await provider.completeJson<unknown>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 15_000,
			signal,
			skipRepair: true
		});
	} catch {
		return { kind: signal?.aborted ? 'cancelled' : 'unavailable' };
	}
	if (signal?.aborted) return { kind: 'cancelled' };
	if (!(await stillCurrent())) return { kind: 'stale' };
	if (signal?.aborted) return { kind: 'cancelled' };
	const parsed = v.safeParse(Reply, raw);
	if (!parsed.success || parsed.output.judgments.length !== prepared.offers.length)
		return { kind: 'rejected' };
	const byNumber = new Map(parsed.output.judgments.map((row) => [row.number, row.judgment]));
	if (
		byNumber.size !== prepared.offers.length ||
		prepared.offers.some((row) => !byNumber.has(row.number))
	)
		return { kind: 'rejected' };
	const judgments = prepared.offers.map((row) => ({ ...row, judgment: byNumber.get(row.number)! }));
	const reviewOnly = prepared.offers
		.filter((row) => byNumber.get(row.number) === 'relevant_for_review')
		.map((row) => ({ ...row, kind: 'review_only' as const }));
	return {
		kind: 'complete',
		receipt: prepared.receipt,
		lexical: prepared.lexical,
		judgments,
		reviewOnly
	};
}
