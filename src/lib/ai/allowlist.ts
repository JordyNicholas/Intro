import type { CompanyFact, JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import { tokenizeJobText } from '$lib/job/job-spec';
import { foldToken } from '$lib/text/fold';

function clean(s: string | undefined): string {
	return (s ?? '').trim();
}

function foldLower(s: string): string {
	return foldToken(s.toLowerCase());
}

function foldedBlob(parts: string[]): string {
	return parts.map(foldLower).join(' ');
}

/**
 * Candidate history + approved company facts. Job title/keywords are not
 * biographical claims — they belong on the prompt allowlist, not fact support.
 */
export function allowlistFromProfileFacts(input: {
	profile: Profile;
	approvedFacts: CompanyFact[];
}): string[] {
	const { profile, approvedFacts } = input;
	const items: string[] = [];
	const id = profile.identity;
	for (const v of [id.fullName, id.headline, id.location, id.email, id.phone, profile.summary]) {
		if (v) items.push(v);
	}
	for (const e of profile.experience) {
		for (const v of [e.title, e.company, e.start, e.end, e.location, ...e.bullets]) {
			if (v) items.push(v);
		}
	}
	for (const e of profile.leadership ?? []) {
		for (const v of [e.title, e.company, e.start, e.end, ...e.bullets]) {
			if (v) items.push(v);
		}
	}
	for (const e of profile.education) {
		for (const v of [e.school, e.degree, e.start, e.end, ...e.details]) {
			if (v) items.push(v);
		}
	}
	items.push(...profile.skills, ...profile.languages, ...profile.links);
	for (const f of approvedFacts) items.push(f.claim);
	return items.map(clean).filter(Boolean);
}

/**
 * Candidate/company facts the LLM may state. JobSpec vocabulary is separate —
 * posting keywords must not become biographical claims on their own.
 */
export function allowlistFromProfileJobFacts(input: {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
}): string[] {
	const { job } = input;
	const items = [...allowlistFromProfileFacts(input)];
	if (job.companyName) items.push(job.companyName);
	if (job.jobTitle) items.push(job.jobTitle);
	if (job.location) items.push(job.location);
	items.push(...(job.keywords ?? []));
	return items.map(clean).filter(Boolean);
}

/** JD wording the tailor may reuse — never a source of employers, dates, or metrics. */
export function vocabAllowlistFromJobSpec(spec: JobSpec): string[] {
	const items = [...spec.keywords, ...spec.mustHave, ...tokenizeJobText(spec.excerpt)];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of items) {
		const key = foldLower(item);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		out.push(item);
	}
	return out;
}

function significantTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.filter((t) => t.length >= 4);
}

function countPhraseHits(text: string, phrases: string[]): number {
	const folded = foldLower(text);
	return phrases.filter((a) => a.trim().length >= 4 && folded.includes(foldLower(a))).length;
}

function yearsIn(text: string): string[] {
	return text.match(/\b(?:19|20)\d{2}\b/g) ?? [];
}

function metricKeys(text: string): string[] {
	const keys: string[] = [];
	for (const m of text.match(/\b\d+(?:[.,]\d+)?\s*%/g) ?? []) {
		keys.push(m.replace(/\s+/g, ''));
	}
	for (const m of text.match(/\$\s*\d[\d,]*(?:\.\d+)?/g) ?? []) {
		keys.push(m.replace(/\s+/g, ''));
	}
	for (const m of text.match(/\b\d+(?:[.,]\d+)?\s*(?:k|m)\b/gi) ?? []) {
		keys.push(foldLower(m.replace(/\s+/g, '')));
	}
	for (const m of text.match(/\b\d+\s*(?:x|times|anos?|years?)\b/gi) ?? []) {
		keys.push(foldLower(m.replace(/\s+/g, ' ')));
	}
	return keys;
}

const ORG_STOP = new Set([
	'i',
	'we',
	'a',
	'an',
	'the',
	'my',
	'our',
	'this',
	'that',
	'and',
	'or',
	'for',
	'with',
	'on',
	'in',
	'at',
	'to',
	'of',
	'present',
	'remote',
	'hybrid',
	'onsite',
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december'
]);

function takeCapitalizedRun(text: string, start: number): string {
	const slice = text.slice(start);
	const words = slice.match(/^([A-ZÁÉÍÓÚÂÊÔÃÕ][\w&.’'-]*(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕ][\w&.’'-]*)*)/);
	if (!words?.[1]) return '';
	const kept: string[] = [];
	for (const w of words[1].split(/\s+/)) {
		if (ORG_STOP.has(foldLower(w))) break;
		kept.push(w);
	}
	return kept.join(' ').trim();
}

function extractOrgMentions(text: string): string[] {
	const out: string[] = [];
	const push = (org: string) => {
		const t = org
			.replace(/\s+/g, ' ')
			.replace(/[.,;:]+$/u, '')
			.trim();
		if (t.length < 3 || t.length > 80) return;
		if (ORG_STOP.has(foldLower(t))) return;
		out.push(t);
	};

	const atPat = /\b(?:at|@|junto à|junto a)\s+/gi;
	let m: RegExpExecArray | null;
	while ((m = atPat.exec(text))) {
		push(takeCapitalizedRun(text, m.index + m[0].length));
	}

	const ptAt = /\b(?:na|no)\s+/gi;
	while ((m = ptAt.exec(text))) {
		push(takeCapitalizedRun(text, m.index + m[0].length));
	}

	const sepPat = /[·•—]\s+/g;
	while ((m = sepPat.exec(text))) {
		push(takeCapitalizedRun(text, m.index + m[0].length));
	}

	// Do not use the `i` flag on the capitalized-run class — it would treat a
	// whole sentence ending in "Labs" as one employer name.
	const suffixPat = new RegExp(
		String.raw`\b([A-ZÁÉÍÓÚÂÊÔÃÕ][\w&.’'-]*(?:\s+[A-ZÁÉÍÓÚÂÊÔÃÕ][\w&.’'-]*)*)\s+(?:Inc\.?|Ltd\.?|LLC|Corp\.?|Corporation|Company|Labs?|GmbH|University|College|Industries|Group|Colony)\b`,
		'g'
	);
	while ((m = suffixPat.exec(text))) {
		push(m[0]);
	}

	return out;
}

function claimsCover(claimsBlob: string, value: string): boolean {
	const needle = foldLower(value);
	return needle.length > 0 && claimsBlob.includes(needle);
}

/** Years, metrics, and employer-like names must appear in the claim allowlist — not only JD vocab. */
function hasInventedClaims(text: string, claims: string[]): boolean {
	const blob = foldedBlob(claims);
	for (const year of yearsIn(text)) {
		if (!claimsCover(blob, year)) return true;
	}
	for (const metric of metricKeys(text)) {
		if (!claimsCover(blob, metric)) return true;
	}
	for (const org of extractOrgMentions(text)) {
		if (!claims.some((c) => foldLower(c).includes(foldLower(org)))) return true;
	}
	return false;
}

function termCoveredBy(term: string, phrases: string[]): boolean {
	const t = foldLower(term);
	if (t.length < 4) return false;
	return phrases.some((phrase) => {
		const p = foldLower(phrase);
		return p.includes(t) || t.includes(p);
	});
}

/** JobSpec skills in the text that are not in candidate history or the vacancy identity. */
function hasUnsupportedJobSpecTerms(
	text: string,
	factClaims: string[],
	vocab: string[],
	vacancyTerms: string[]
): boolean {
	const folded = foldLower(text);
	for (const term of vocab) {
		const t = term.trim();
		if (t.length < 4) continue;
		if (!folded.includes(foldLower(t))) continue;
		if (termCoveredBy(t, factClaims) || termCoveredBy(t, vacancyTerms)) continue;
		return true;
	}
	return false;
}

/**
 * Claim grounding + optional JobSpec vocabulary overlap.
 * JD wording may appear when employers/dates/metrics stay on the claim allowlist.
 * `factClaims` is candidate history; JobSpec vocab never supports a letter fact.
 * `vacancyTerms` (job title / company / location) may appear in a letter opening.
 */
export function textLooksGrounded(
	text: string,
	claims: string[],
	vocab: string[] = [],
	factClaims: string[] = claims,
	vacancyTerms: string[] = []
): boolean {
	if (!claims.length && !vocab.length) return true;
	if (hasInventedClaims(text, claims)) return false;

	const letterRule = vacancyTerms.length > 0 || factClaims !== claims;
	const factHits = countPhraseHits(text, letterRule ? factClaims : claims);
	const vocabHits = countPhraseHits(text, vocab);
	if (hasUnsupportedJobSpecTerms(text, factClaims, vocab, vacancyTerms)) {
		if (letterRule || factHits === 0) return false;
	}

	const supportHits = letterRule
		? factHits + countPhraseHits(text, vacancyTerms)
		: factHits + vocabHits;
	if (supportHits === 0) {
		if (vocabHits > 0) return false;
		return text.length < 80 && yearsIn(text).length === 0;
	}
	if (text.length < 100) return true;

	const blob = foldedBlob(
		letterRule ? [...factClaims, ...vacancyTerms, ...vocab] : [...claims, ...vocab]
	);
	const tokens = significantTokens(text);
	if (tokens.length === 0) return supportHits > 0;
	const grounded = tokens.filter((t) => blob.includes(t));
	return grounded.length / tokens.length >= 0.35 || supportHits >= 2;
}

export type GroundedSection<T extends { id: string; body: string }> = T & {
	source: 'llm' | 'draft';
};

/**
 * Keep the draft section when the LLM rewrite fails grounding or is missing.
 * Never omit a section that the draft already had (experience must not vanish).
 */
export function keepDraftSectionsWhenUngrounded<T extends { id: string; body: string }>(
	draft: T[],
	llm: T[],
	claims: string[],
	vocab: string[]
): GroundedSection<T>[] {
	const llmById = new Map<string, T>();
	for (const section of llm) {
		if (!llmById.has(section.id)) llmById.set(section.id, section);
	}
	const out: GroundedSection<T>[] = [];
	const seen = new Set<string>();
	for (const prior of draft) {
		seen.add(prior.id);
		const candidate = llmById.get(prior.id);
		if (candidate && textLooksGrounded(candidate.body, claims, vocab)) {
			out.push({ ...candidate, source: 'llm' });
		} else {
			out.push({ ...prior, source: 'draft' });
		}
	}
	for (const extra of llm) {
		if (seen.has(extra.id)) continue;
		if (!textLooksGrounded(extra.body, claims, vocab)) continue;
		seen.add(extra.id);
		out.push({ ...extra, source: 'llm' });
	}
	return out;
}

export type GroundedParagraph = { text: string; source: 'llm' | 'draft' };

/** Per-slot letter fallback: ungrounded LLM prose yields the deterministic paragraph, not a drop. */
export function keepDraftParagraphsWhenUngrounded(
	llm: string[],
	draft: string[],
	claims: string[],
	vocab: string[],
	factClaims: string[] = claims,
	vacancyTerms: string[] = []
): GroundedParagraph[] {
	const out: GroundedParagraph[] = [];
	for (let i = 0; i < llm.length; i++) {
		const candidate = llm[i];
		if (candidate && textLooksGrounded(candidate, claims, vocab, factClaims, vacancyTerms)) {
			out.push({ text: candidate, source: 'llm' });
			continue;
		}
		const prior = draft[i];
		if (prior) out.push({ text: prior, source: 'draft' });
	}
	return out;
}
