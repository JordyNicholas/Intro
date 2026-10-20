import * as v from 'valibot';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import { foldToken } from '$lib/text/fold';

export type TailorClaimSpan = { start: number; end: number };

export type TailorClaim = {
	text: string;
	supported: boolean;
	sourceRef?: string;
	span?: TailorClaimSpan | null;
};

export type TailorSection = {
	id: string;
	title: string;
	content: string;
	claims: TailorClaim[];
};

export type GenerationWarningKind = 'unsupported_claim' | 'schema_repaired' | 'truncated';

export type GenerationWarning = {
	kind: GenerationWarningKind;
	sectionId?: string;
	message: string;
};

export type GenerationStatus = {
	source: 'llm' | 'fallback';
	code: GenerationErrorCode | null;
	warnings: GenerationWarning[];
};

export type GenerationStageStep = 'tailor_cv' | 'tailor_letter' | 'revise';

export type GenerationStage = {
	step: GenerationStageStep;
	state: 'ok' | 'fallback' | 'error';
	errorCode?: GenerationErrorCode;
};

export type TailorCvLlmOutput = {
	headerLines: string[];
	sections: TailorSection[];
};

const SpanSchema = v.object({
	start: v.number(),
	end: v.number()
});

const TailorClaimSchema = v.object({
	text: v.pipe(v.string(), v.minLength(1)),
	supported: v.boolean(),
	sourceRef: v.optional(v.string()),
	span: v.optional(v.nullable(SpanSchema))
});

/** Accepts the new contract plus the pre-E-F2a `{ id, body }` alias. */
const TailorSectionLlmSchema = v.object({
	id: v.pipe(v.string(), v.minLength(1)),
	title: v.optional(v.string()),
	content: v.optional(v.string()),
	body: v.optional(v.string()),
	claims: v.optional(v.array(TailorClaimSchema))
});

export const TailorCvLlmSchema = v.object({
	headerLines: v.array(v.string()),
	sections: v.array(TailorSectionLlmSchema)
});

export type HistoryEntry = {
	sourceRef: string;
	text: string;
	folded: string;
};

function foldLower(s: string): string {
	return foldToken(s.toLowerCase());
}

function issueMessage(issues: v.BaseIssue<unknown>[]): string {
	return issues
		.map((issue) => issue.message)
		.filter(Boolean)
		.slice(0, 4)
		.join('; ');
}

function normalizeClaim(claim: v.InferOutput<typeof TailorClaimSchema>): TailorClaim {
	const out: TailorClaim = {
		text: claim.text.trim(),
		supported: claim.supported
	};
	if (claim.sourceRef?.trim()) out.sourceRef = claim.sourceRef.trim();
	if (claim.span === null) out.span = null;
	else if (claim.span) out.span = { start: claim.span.start, end: claim.span.end };
	return out;
}

function normalizeSection(section: v.InferOutput<typeof TailorSectionLlmSchema>): TailorSection {
	return {
		id: section.id.trim(),
		title: (section.title ?? '').trim(),
		content: (section.content ?? section.body ?? '').trim(),
		claims: (section.claims ?? []).map(normalizeClaim).filter((c) => c.text)
	};
}

export function parseTailorCvLlm(
	raw: unknown
): { ok: true; value: TailorCvLlmOutput } | { ok: false; message: string } {
	const parsed = v.safeParse(TailorCvLlmSchema, raw);
	if (!parsed.success) {
		return {
			ok: false,
			message: issueMessage(parsed.issues) || 'LLM output failed the tailor_cv schema.'
		};
	}
	return {
		ok: true,
		value: {
			headerLines: parsed.output.headerLines.map((line) => line.trim()).filter(Boolean),
			sections: parsed.output.sections.map(normalizeSection).filter((s) => s.id)
		}
	};
}

function pushHistory(entries: HistoryEntry[], sourceRef: string, ...parts: (string | undefined)[]) {
	const text = parts
		.map((p) => (p ?? '').trim())
		.filter(Boolean)
		.join(' ');
	if (!text) return;
	entries.push({ sourceRef, text, folded: foldLower(text) });
}

/** Stable paths into the candidate profile (`experience[2]`, `skills[0]`, …). */
export function candidateHistory(profile: Profile): HistoryEntry[] {
	const entries: HistoryEntry[] = [];
	const id = profile.identity;
	pushHistory(entries, 'identity', id.fullName, id.headline, id.location, id.email, id.phone);
	if (profile.summary) pushHistory(entries, 'summary', profile.summary);
	profile.experience.forEach((item, i) => {
		pushHistory(
			entries,
			`experience[${i}]`,
			item.title,
			item.company,
			item.start,
			item.end,
			item.location,
			...item.bullets
		);
	});
	(profile.leadership ?? []).forEach((item, i) => {
		pushHistory(
			entries,
			`leadership[${i}]`,
			item.title,
			item.company,
			item.start,
			item.end,
			...item.bullets
		);
	});
	profile.education.forEach((item, i) => {
		pushHistory(
			entries,
			`education[${i}]`,
			item.school,
			item.degree,
			item.start,
			item.end,
			...item.details
		);
	});
	profile.skills.forEach((skill, i) => pushHistory(entries, `skills[${i}]`, skill));
	profile.languages.forEach((lang, i) => pushHistory(entries, `languages[${i}]`, lang));
	profile.links.forEach((link, i) => pushHistory(entries, `links[${i}]`, link));
	(profile.certifications ?? []).forEach((cert, i) =>
		pushHistory(entries, `certifications[${i}]`, cert)
	);
	return entries;
}

/** Whole tokens — 'SQL' must not match 'PostgreSQL', 'Java' must not match 'JavaScript'. */
function historyTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.map((token) => token.replace(/^[.#]+|[.#]+$/g, ''))
		.filter((token) => token.length >= 2);
}

function containsAllTokens(haystack: readonly string[], needles: readonly string[]): boolean {
	if (!needles.length) return false;
	const set = new Set(haystack);
	return needles.every((token) => set.has(token));
}

export function historySupports(text: string, history: HistoryEntry[]): HistoryEntry | undefined {
	const claimTokens = historyTokens(text);
	if (!claimTokens.length) return undefined;

	const contained = history.find((entry) =>
		containsAllTokens(historyTokens(entry.text), claimTokens)
	);
	if (contained) return contained;

	// Longer claims may wrap a history fact plus extra wording; still whole-token.
	if (claimTokens.join('').length < 24) return undefined;
	return history.find((entry) => {
		const histTokens = historyTokens(entry.text);
		if (!histTokens.length) return false;
		return containsAllTokens(claimTokens, histTokens);
	});
}

function splitSkillTokens(content: string): string[] {
	return content
		.split(/[\n,•|/]+/)
		.map((part) => part.replace(/^[-*]\s+/, '').trim())
		.filter((part) => part.length >= 2 && part.length <= 80);
}

function extractContentClaims(section: TailorSection): TailorClaim[] {
	if (section.claims.length) return section.claims.map((c) => ({ ...c }));
	if (section.id === 'skills' || section.id === 'languages') {
		return splitSkillTokens(section.content).map((text) => ({ text, supported: true }));
	}
	return section.content
		.split('\n')
		.map((line) => line.replace(/^[-*•]\s+/, '').trim())
		.filter((line) => line.length >= 8)
		.map((text) => ({ text, supported: true }));
}

function jdTerms(jobSpec: JobSpec | null | undefined): string[] {
	if (!jobSpec) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const term of [...jobSpec.mustHave, ...jobSpec.keywords]) {
		const t = term.trim();
		const key = foldLower(t);
		if (t.length < 4 || seen.has(key)) continue;
		seen.add(key);
		out.push(t);
	}
	return out;
}

function contentHasTerm(content: string, term: string): boolean {
	return foldLower(content).includes(foldLower(term));
}

/**
 * Re-evaluate claims against candidate history. JD vocabulary never counts as support.
 * After a repair, spans are cleared so the UI can fall back to the per-section list.
 */
export function auditTailorSections(input: {
	sections: TailorSection[];
	profile: Profile;
	jobSpec?: JobSpec | null;
	repaired?: boolean;
}): { sections: TailorSection[]; warnings: GenerationWarning[] } {
	const history = candidateHistory(input.profile);
	const terms = jdTerms(input.jobSpec);
	const warnings: GenerationWarning[] = [];
	const sections = input.sections.map((section) => {
		const seen = new Set<string>();
		const claims: TailorClaim[] = [];
		const push = (claim: TailorClaim) => {
			const key = foldLower(claim.text);
			if (!key || seen.has(key)) return;
			seen.add(key);
			const match = historySupports(claim.text, history);
			const supported = Boolean(match);
			const next: TailorClaim = {
				text: claim.text,
				supported,
				span: input.repaired ? null : (claim.span ?? undefined)
			};
			if (match) next.sourceRef = match.sourceRef;
			claims.push(next);
			if (!supported) {
				warnings.push({
					kind: 'unsupported_claim',
					sectionId: section.id,
					message: `Claim is not in the candidate history: ${claim.text}`
				});
			}
		};

		for (const claim of extractContentClaims(section)) push(claim);

		for (const term of terms) {
			if (!contentHasTerm(section.content, term)) continue;
			if (historySupports(term, history)) continue;
			push({ text: term, supported: false });
		}

		return {
			id: section.id,
			title: section.title,
			content: section.content,
			claims
		};
	});
	return { sections, warnings };
}

export function sectionsFromDraft(
	draft: { id: string; heading: string; body: string }[]
): TailorSection[] {
	return draft.map((section) => ({
		id: section.id,
		title: section.heading,
		content: section.body,
		claims: []
	}));
}

export function tailorStatus(input: {
	source: 'llm' | 'fallback';
	code?: GenerationErrorCode | null;
	warnings?: GenerationWarning[];
}): GenerationStatus {
	return {
		source: input.source,
		code: input.code ?? null,
		warnings: input.warnings ?? []
	};
}

export function tailorCvStage(
	state: GenerationStage['state'],
	errorCode?: GenerationErrorCode
): GenerationStage[] {
	return errorCode ? [{ step: 'tailor_cv', state, errorCode }] : [{ step: 'tailor_cv', state }];
}
