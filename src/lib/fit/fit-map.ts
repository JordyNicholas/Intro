import { FIT_REVIEW_KEYWORD_MAX, JOBSPEC_MUST_HAVE_MAX } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import {
	profileEvidenceSpans,
	profileHasEvidence,
	type EvidenceRef,
	type EvidenceSection
} from '$lib/profile/evidence';
import { foldLower, foldToken } from '$lib/text/fold';
import { aliasForms, isRestrictedSkillForm } from '$lib/text/synonyms';

export type { EvidenceRef, EvidenceSection } from '$lib/profile/evidence';

export const FIT_MAP_SCHEMA_VERSION = 1 as const;
export const FIT_MUST_HAVE_MAX = JOBSPEC_MUST_HAVE_MAX;
export const FIT_KEYWORD_MAX = FIT_REVIEW_KEYWORD_MAX;
export const FIT_EVIDENCE_MAX = 3;

export type FitLang = 'en' | 'pt';
export type FitOrigin = 'mustHave' | 'keyword';
export type FitStatus = 'evidenced' | 'weak' | 'not_found';
export type FitMatchKind = 'exact' | 'folded' | 'alias';

export type FitEvidence = {
	ref: EvidenceRef;
	quote: string;
	matchedBy: FitMatchKind;
	/** Set only when `matchedBy` is `alias` — the alias form that hit. */
	matchedForm?: string;
};

export type FitItem = {
	id: string;
	term: string;
	origin: FitOrigin;
	status: FitStatus;
	evidence: FitEvidence[];
	evidenceTotal: number;
};

export type FitBucketSummary = {
	total: number;
	evidenced: number;
	weak: number;
	not_found: number;
};

export type FitMap = {
	schemaVersion: 1;
	lang: FitLang;
	items: FitItem[];
	summary: Record<FitOrigin, FitBucketSummary>;
	limits: {
		mustHaveMax: typeof FIT_MUST_HAVE_MAX;
		keywordMax: typeof FIT_KEYWORD_MAX;
		specSource: 'derived' | 'edited';
	};
};

export type FitMapResult =
	{ ok: true; map: FitMap } | { ok: false; code: 'jd_empty' | 'profile_empty' };

type TextToken = {
	raw: string;
	folded: string;
	start: number;
	end: number;
};

/** Keep `-` / `&` / `.` inside a token so `C-level`, `R&D`, `Node.js` stay whole. */
const TOKEN_RE = /[0-9A-Za-z+#]+(?:[.&-][0-9A-Za-z+#]+)*/g;

/**
 * Function words are never significant tokens and never quotes.
 * A false `not_found` is acceptable; a fabricated `evidenced` / `weak` is not.
 */
const FIT_STOP = new Set([
	'a',
	'an',
	'the',
	'and',
	'or',
	'of',
	'in',
	'on',
	'at',
	'to',
	'for',
	'from',
	'by',
	'with',
	'as',
	'into',
	'over',
	'via',
	'per',
	'plus',
	'using',
	'o',
	'os',
	'as',
	'um',
	'uma',
	'uns',
	'umas',
	'de',
	'da',
	'do',
	'das',
	'dos',
	'e',
	'em',
	'no',
	'na',
	'nos',
	'nas',
	'para',
	'por',
	'com',
	'sem',
	'ao',
	'aos',
	'pelo',
	'pela',
	'pelos',
	'pelas',
	'years',
	'year',
	'anos',
	'ano',
	'experience',
	'experiencia'
]);

function isStopFolded(folded: string): boolean {
	return FIT_STOP.has(folded);
}

/** Fold accents first, then tokenize, mapping offsets back onto the original. */
function foldAlign(text: string): { folded: string; origAt: number[] } {
	let folded = '';
	const origAt: number[] = [];
	for (let i = 0; i < text.length; i++) {
		const mapped = foldToken(text[i]!.toLowerCase());
		for (const ch of mapped) {
			folded += ch;
			origAt.push(i);
		}
	}
	return { folded, origAt };
}

function tokenize(text: string): TextToken[] {
	const { folded, origAt } = foldAlign(text);
	const tokens: TextToken[] = [];
	const re = new RegExp(TOKEN_RE.source, 'g');
	let match: RegExpExecArray | null;
	while ((match = re.exec(folded))) {
		const foldedRaw = match[0] ?? '';
		const foldedTok = foldedRaw.replace(/^[.#]+|[.#]+$/g, '');
		if (!foldedTok) continue;
		const fs = match.index;
		const fe = fs + foldedRaw.length;
		const start = origAt[fs] ?? 0;
		const end = fe < origAt.length ? (origAt[fe] ?? text.length) : text.length;
		if (end <= start) continue;
		const raw = text.slice(start, end);
		tokens.push({ raw, folded: foldedTok, start, end });
	}
	return tokens;
}

function significantTokens(tokens: TextToken[]): TextToken[] {
	return tokens.filter((token) => {
		if (isStopFolded(token.folded)) return false;
		if (/^[0-9]+$/.test(token.folded)) return false;
		return true;
	});
}

function formAllowed(form: string, section: EvidenceSection): boolean {
	if (section === 'skills') return true;
	return !isRestrictedSkillForm(form);
}

function quoteIsStop(spanText: string, start: number, end: number, term: string): boolean {
	const foldedQuote = foldLower(spanText.slice(start, end).trim());
	if (!isStopFolded(foldedQuote)) return false;
	return foldLower(term.trim()) !== foldedQuote;
}

function windowEquals(
	hay: TextToken[],
	needles: TextToken[],
	kind: 'exact' | 'folded'
): { start: number; end: number } | null {
	if (!needles.length || needles.length > hay.length) return null;
	for (let i = 0; i <= hay.length - needles.length; i++) {
		const ok = needles.every((needle, offset) => {
			const token = hay[i + offset];
			if (!token) return false;
			return kind === 'exact' ? token.raw === needle.raw : token.folded === needle.folded;
		});
		if (ok) {
			const first = hay[i];
			const last = hay[i + needles.length - 1];
			if (!first || !last) return null;
			return { start: first.start, end: last.end };
		}
	}
	return null;
}

function phraseHit(
	hay: TextToken[],
	phrase: string
): { matchedBy: 'exact' | 'folded'; start: number; end: number } | null {
	const needles = tokenize(phrase);
	if (!needles.length) return null;
	const exact = windowEquals(hay, needles, 'exact');
	if (exact) return { matchedBy: 'exact', ...exact };
	const folded = windowEquals(hay, needles, 'folded');
	if (folded) return { matchedBy: 'folded', ...folded };
	return null;
}

type SpanHit = {
	matchedBy: FitMatchKind;
	matchedForm?: string;
	start: number;
	end: number;
	coverage: 'full' | 'partial';
};

function findNeedle(
	hay: TextToken[],
	needle: TextToken,
	section: EvidenceSection
): TextToken | null {
	if (!formAllowed(needle.raw, section)) return null;
	const exact = hay.find((token) => token.raw === needle.raw);
	if (exact) return exact;
	const folded = hay.find((token) => token.folded === needle.folded);
	if (folded) return folded;
	for (const form of aliasForms(needle.raw)) {
		if (!formAllowed(form, section)) continue;
		const aliasTokens = tokenize(form);
		if (aliasTokens.length === 1) {
			const hit = hay.find((token) => token.folded === aliasTokens[0]?.folded);
			if (hit) return hit;
		}
		const window = windowEquals(hay, aliasTokens, 'folded');
		if (window) {
			return hay.find((token) => token.start === window.start) ?? null;
		}
	}
	return null;
}

function matchSpan(spanText: string, term: string, section: EvidenceSection): SpanHit | null {
	const hay = tokenize(spanText);
	if (!hay.length) return null;

	if (formAllowed(term, section)) {
		const full = phraseHit(hay, term);
		if (full && !quoteIsStop(spanText, full.start, full.end, term)) {
			return { ...full, coverage: 'full' };
		}
	}

	for (const form of aliasForms(term)) {
		if (!formAllowed(form, section)) continue;
		const aliased = phraseHit(hay, form);
		if (aliased && !quoteIsStop(spanText, aliased.start, aliased.end, term)) {
			return {
				matchedBy: 'alias',
				matchedForm: form,
				start: aliased.start,
				end: aliased.end,
				coverage: 'full'
			};
		}
	}

	const needed = significantTokens(tokenize(term));
	if (needed.length <= 1) return null;
	const located = needed.map((token) => findNeedle(hay, token, section));
	const hits = located.filter((token): token is TextToken => token !== null);
	if (!hits.length) return null;
	const start = Math.min(...hits.map((token) => token.start));
	const end = Math.max(...hits.map((token) => token.end));
	if (quoteIsStop(spanText, start, end, term)) return null;
	if (hits.length === needed.length) {
		return { matchedBy: 'folded', start, end, coverage: 'full' };
	}
	return { matchedBy: 'folded', start, end, coverage: 'partial' };
}

function uniqueTerms(terms: readonly string[], limit: number, skip: Set<string>): string[] {
	const out: string[] = [];
	const seen = new Set<string>(skip);
	for (const raw of terms) {
		const term = raw.trim();
		if (!term) continue;
		const key = foldLower(term);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		out.push(term);
		if (out.length >= limit) break;
	}
	return out;
}

function emptySummary(): FitBucketSummary {
	return { total: 0, evidenced: 0, weak: 0, not_found: 0 };
}

function tally(items: FitItem[], origin: FitOrigin): FitBucketSummary {
	const summary = emptySummary();
	for (const item of items) {
		if (item.origin !== origin) continue;
		summary[item.status] += 1;
		summary.total += 1;
	}
	return summary;
}

function toEvidence(spanText: string, ref: EvidenceRef, hit: SpanHit): FitEvidence {
	return {
		ref,
		quote: spanText.slice(hit.start, hit.end),
		matchedBy: hit.matchedBy,
		...(hit.matchedBy === 'alias' && hit.matchedForm ? { matchedForm: hit.matchedForm } : {})
	};
}

function buildItem(term: string, origin: FitOrigin, index: number, profile: Profile): FitItem {
	const fullHits: FitEvidence[] = [];
	const partialHits: FitEvidence[] = [];
	for (const span of profileEvidenceSpans(profile)) {
		const hit = matchSpan(span.text, term, span.ref.section);
		if (!hit) continue;
		const evidence = toEvidence(span.text, span.ref, hit);
		if (hit.coverage === 'full') fullHits.push(evidence);
		else partialHits.push(evidence);
	}

	if (fullHits.length) {
		return {
			id: `${origin}:${index}`,
			term,
			origin,
			status: 'evidenced',
			evidence: fullHits.slice(0, FIT_EVIDENCE_MAX),
			evidenceTotal: fullHits.length
		};
	}
	if (partialHits.length) {
		return {
			id: `${origin}:${index}`,
			term,
			origin,
			status: 'weak',
			evidence: partialHits.slice(0, FIT_EVIDENCE_MAX),
			evidenceTotal: partialHits.length
		};
	}
	return {
		id: `${origin}:${index}`,
		term,
		origin,
		status: 'not_found',
		evidence: [],
		evidenceTotal: 0
	};
}

/**
 * Deterministic fit map. No LLM, no network, no clock.
 *
 * Weak: a multi-token term where at least one significant token (not a stop word)
 * appears as a whole token in a profile span, but not every significant token
 * appears in that same span. Single-token terms are never weak. Stopwords are
 * never quotes. Ambiguous aliases (Node, Go, C, …) match only in `skills`.
 * Evidenced requires every significant token in the same span (consecutive
 * phrase first; exact, then folded, then alias).
 */
export function buildFitMap(input: {
	spec: Pick<JobSpec, 'keywords' | 'mustHave'>;
	profile: Profile | null | undefined;
	lang: FitLang;
	/** When provided, a blank posting is `jd_empty` even if spec still has leftover tokens. */
	jobText?: string;
}): FitMapResult {
	const mustHave = uniqueTerms(input.spec.mustHave, FIT_MUST_HAVE_MAX, new Set());
	const keywords = uniqueTerms(
		input.spec.keywords,
		FIT_KEYWORD_MAX,
		new Set(mustHave.map((term) => foldLower(term)))
	);
	const jobTextEmpty = input.jobText !== undefined && !input.jobText.trim();
	if (jobTextEmpty || (mustHave.length === 0 && keywords.length === 0)) {
		return { ok: false, code: 'jd_empty' };
	}
	if (!profileHasEvidence(input.profile)) {
		return { ok: false, code: 'profile_empty' };
	}

	const items: FitItem[] = [];
	mustHave.forEach((term, index) => items.push(buildItem(term, 'mustHave', index, input.profile!)));
	keywords.forEach((term, index) => items.push(buildItem(term, 'keyword', index, input.profile!)));

	return {
		ok: true,
		map: {
			schemaVersion: FIT_MAP_SCHEMA_VERSION,
			lang: input.lang,
			items,
			summary: {
				mustHave: tally(items, 'mustHave'),
				keyword: tally(items, 'keyword')
			},
			limits: {
				mustHaveMax: FIT_MUST_HAVE_MAX,
				keywordMax: FIT_KEYWORD_MAX,
				specSource: 'derived'
			}
		}
	};
}
