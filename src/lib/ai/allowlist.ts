import type { CompanyFact, JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import { tokenizeJobText } from '$lib/job/job-spec';
import {
	contentHasTerm,
	historySupports,
	historyTokens,
	splitContentUnits,
	type HistoryEntry
} from '$lib/cv/tailor-schema';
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

/**
 * JobSpec skills that letters must ground in candidate history.
 * Tokens that only repeat the vacancy title/company are identity, not a skill,
 * unless they also appear in mustHave (Kubernetes in "Kubernetes Engineer").
 */
export function skillVocabFromJobSpec(spec: JobSpec, vacancyTerms: string[] = []): string[] {
	const identity = new Set(vacancyTerms.flatMap((term) => groundingTokens(term)));
	const mustHaveKeys = new Set(spec.mustHave.map((item) => foldLower(item.trim())).filter(Boolean));
	const mustHaveTokens = new Set(spec.mustHave.flatMap((item) => groundingTokens(item)));
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of [...spec.mustHave, ...spec.keywords]) {
		const trimmed = item.trim();
		const key = foldLower(trimmed);
		if (!key || seen.has(key)) continue;
		const tokens = groundingTokens(trimmed);
		const shortSkill = isSingleCharTechTerm(trimmed);
		if (!tokens.length && !shortSkill) continue;
		if (tokens.length) {
			const identityOnly =
				tokens.every((token) => identity.has(token)) &&
				!mustHaveKeys.has(key) &&
				!tokens.some((token) => mustHaveTokens.has(token));
			if (identityOnly) continue;
		}
		seen.add(key);
		out.push(trimmed);
	}
	return out;
}

function significantTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.filter((t) => t.length >= 4);
}

/** Inc/Ltd-style legal suffixes — not distinctive name words such as Health or Labs. */
const ORG_SUFFIXES = new Set(['inc', 'ltd', 'llc', 'lda', 'gmbh', 'plc', 'corp', 'sa']);

function canonicalizeGroundingToken(token: string): string {
	if (token === 'node.js' || token === 'nodejs') return 'node';
	return token;
}

/**
 * Whole tokens — same rule as #101: 'SQL' must not match 'PostgreSQL'.
 * Keep C# / F# (do not strip trailing #). Profile `Node` covers `Node.js`.
 */
function groundingTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.map((token) => token.replace(/^[.#]+/, '').replace(/\.+$/, ''))
		.map(canonicalizeGroundingToken)
		.filter((token) => token.length >= 2);
}

function tokensEqual(left: readonly string[], right: readonly string[]): boolean {
	return left.length === right.length && left.every((token, i) => token === right[i]);
}

function stripOrgSuffixes(tokens: readonly string[]): string[] {
	const out = [...tokens];
	while (out.length && ORG_SUFFIXES.has(out[out.length - 1]!)) out.pop();
	return out;
}

function titleMatches(phrase: string, field: string): boolean {
	return tokensEqual(groundingTokens(phrase), groundingTokens(field));
}

function orgMatches(phrase: string, field: string): boolean {
	return tokensEqual(
		stripOrgSuffixes(groundingTokens(phrase)),
		stripOrgSuffixes(groundingTokens(field))
	);
}

function hasConsecutiveTokens(haystack: readonly string[], needles: readonly string[]): boolean {
	if (!needles.length || needles.length > haystack.length) return false;
	return tokenStarts(haystack, needles).length > 0;
}

function tokenStarts(haystack: readonly string[], needles: readonly string[]): number[] {
	if (!needles.length || needles.length > haystack.length) return [];
	const starts: number[] = [];
	for (let i = 0; i <= haystack.length - needles.length; i++) {
		if (needles.every((token, offset) => haystack[i + offset] === token)) starts.push(i);
	}
	return starts;
}

/** Vocab that only appears inside the vacancy title/company span is naming the role, not a skill claim. */
function coveredByVacancyNaming(
	haystack: readonly string[],
	needles: readonly string[],
	vacancyTerms: string[]
): boolean {
	const starts = tokenStarts(haystack, needles);
	if (!starts.length) return true;
	const spans = vacancyTerms.flatMap((term) => {
		const tokens = groundingTokens(term);
		return tokenStarts(haystack, tokens).map((start) => [start, start + tokens.length] as const);
	});
	return starts.every((start) =>
		spans.some(([from, to]) => start >= from && start + needles.length <= to)
	);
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

// Narrowly recognize common first-person achievement statements, not employer
// facts or statements of interest. This is not a general factual equivalence test.
const CANDIDATE_ACHIEVEMENT =
	/\b(?:(?:i|we|my team) (?:have |had )?(?:built|created|led|reduced|cut|increased|improved|saved|delivered|developed|launched|implemented|achieved|managed|supported|grew)|construi|criei|liderei|reduzi|aumentei|melhorei|economizei|entreguei|desenvolvi|lancei|implementei|alcancei|gerenciei|apoiei)\b/;

function literalAchievementKey(text: string): string {
	return text
		.normalize('NFC')
		.toLowerCase()
		.trim()
		.replace(/[.!?]+$/u, '')
		.replace(/\s+/gu, ' ');
}

export function candidateQuantityCheck(
	profilePhrases: readonly string[],
	approvedMetricPhrases?: readonly string[]
): (text: string) => boolean {
	const metrics = new Set(profilePhrases.flatMap(metricKeys));
	const years = new Set(profilePhrases.flatMap(yearsIn));
	const reviewed = approvedMetricPhrases
		? new Set(
				approvedMetricPhrases
					.filter((source) => metricKeys(source).length)
					.flatMap((source) => {
						const key = literalAchievementKey(source);
						// English résumé bullets often start with a past-tense verb.
						// Allow that literal sentence in first person, not a new action,
						// changed qualifier, or combination of independently approved results.
						const firstPerson = `i ${key}`;
						return !CANDIDATE_ACHIEVEMENT.test(foldLower(key)) &&
							CANDIDATE_ACHIEVEMENT.test(foldLower(firstPerson))
							? [key, firstPerson]
							: [key];
					})
			)
		: null;
	return (text) =>
		splitContentUnits(text).units.every((unit) => {
			if (!CANDIDATE_ACHIEVEMENT.test(foldLower(unit))) return true;
			if (!yearsIn(unit).every((year) => years.has(year))) return false;
			const figures = metricKeys(unit);
			if (!figures.length) return true;
			// A matching set of numbers is not proof that the result belongs to
			// the same accomplishment. Until approved rewrites can be verified,
			// abstain on nonliteral quantified proof and retain the drafted source.
			if (reviewed) return reviewed.has(literalAchievementKey(unit));
			return figures.every((metric) => metrics.has(metric));
		});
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
	const words = slice.match(/^\p{Lu}[\p{L}\p{M}\d_&.’'-]*(?:\s+\p{Lu}[\p{L}\p{M}\d_&.’'-]*)*/u);
	if (!words) return '';
	const kept: string[] = [];
	for (const w of words[0].split(/\s+/)) {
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
		if (!claims.some((c) => orgMatches(org, c))) return true;
	}
	return false;
}

function isSingleCharTechTerm(term: string): boolean {
	const tokens = historyTokens(term);
	return tokens.length === 1 && (tokens[0] === 'c' || tokens[0] === 'r');
}

function termCoveredBy(term: string, phrases: string[]): boolean {
	if (isSingleCharTechTerm(term)) {
		return phrases.some((phrase) => contentHasTerm(phrase, term));
	}
	const needles = groundingTokens(term);
	if (!needles.length) return false;
	return phrases.some((phrase) => hasConsecutiveTokens(groundingTokens(phrase), needles));
}

/** JobSpec skills in the text that are not whole tokens in candidate history. */
function hasUnsupportedJobSpecTerms(
	text: string,
	historyPhrases: string[],
	vocab: string[],
	vacancyTerms: string[]
): boolean {
	const haystack = groundingTokens(text);
	for (const term of vocab) {
		if (isSingleCharTechTerm(term)) {
			if (!contentHasTerm(text, term)) continue;
			if (termCoveredBy(term, historyPhrases)) continue;
			if (coveredByVacancyNaming(historyTokens(text), historyTokens(term), vacancyTerms)) {
				continue;
			}
			return true;
		}
		const needles = groundingTokens(term);
		if (!needles.length) continue;
		if (!hasConsecutiveTokens(haystack, needles)) continue;
		if (termCoveredBy(term, historyPhrases)) continue;
		if (coveredByVacancyNaming(haystack, needles, vacancyTerms)) continue;
		return true;
	}
	return false;
}

function vacancyOwnsTitle(phrase: string, vacancyTerms: string[]): boolean {
	return vacancyTerms.some((term) => titleMatches(phrase, term));
}

function vacancyOwnsOrg(phrase: string, vacancyTerms: string[]): boolean {
	return vacancyTerms.some((term) => orgMatches(phrase, term));
}

const TITLE_GLUE_WORDS = new Set(['of', 'de', 'do', 'da', 'dos', 'das']);
const NOT_TITLE_HEADS = new Set([
	'team',
	'equipe',
	'time',
	'group',
	'grupo',
	'squad',
	'chapter',
	'api',
	'apis',
	'sdk'
]);
const TITLE_HEADS = new Set([
	'engineer',
	'developer',
	'manager',
	'director',
	'analyst',
	'designer',
	'architect',
	'consultant',
	'specialist',
	'lead',
	'head',
	'vp',
	'svp',
	'evp',
	'president',
	'ceo',
	'cto',
	'cfo',
	'coo',
	'cmo',
	'ciso',
	'founder',
	'cofounder',
	'intern',
	'officer',
	'coordinator',
	'administrator',
	'scientist',
	'researcher',
	'recruiter',
	'accountant',
	'counsel',
	'partner',
	'principal',
	'fellow',
	'professor',
	'teacher',
	'instructor',
	'producer',
	'operator',
	'technician',
	'associate',
	'executive',
	'supervisor',
	'planner',
	'strategist',
	'representative',
	'assistant',
	'secretary',
	'treasurer',
	'chair',
	'chairman',
	'chairwoman',
	'chief',
	'owner',
	'advisor',
	'adviser',
	'evangelist',
	'advocate',
	'programmer',
	'sre',
	'pm',
	'po',
	'engenheiro',
	'engenheira',
	'desenvolvedor',
	'desenvolvedora',
	'gerente',
	'diretor',
	'diretora',
	'analista',
	'arquiteto',
	'arquiteta',
	'consultor',
	'consultora',
	'especialista',
	'estagiario',
	'estagiaria',
	'coordenador',
	'coordenadora',
	'presidente',
	'fundador',
	'fundadora',
	'pesquisador',
	'pesquisadora',
	'cientista',
	'tecnico',
	'tecnica',
	'assistente',
	'supervisor',
	'supervisora',
	'vendedor',
	'vendedora',
	'representante',
	'advogado',
	'advogada',
	'professor',
	'professora',
	'programador',
	'programadora',
	'administrador',
	'administradora',
	'lider',
	'chefe',
	'socio',
	'socia',
	'dono',
	'dona',
	'trainee',
	'aprendiz',
	'investigador',
	'investigadora'
]);

/** Role-at-org spans must look like a job title, not a tech/product/team name. */
function looksLikeJobTitle(
	phrase: string,
	history: HistoryEntry[],
	vacancyTerms: string[]
): boolean {
	if (history.some((entry) => entry.kind === 'title' && titleMatches(phrase, entry.text))) {
		return true;
	}
	if (vacancyTerms.some((term) => titleMatches(phrase, term))) return true;
	const tokens = groundingTokens(phrase);
	if (!tokens.length) return false;
	const last = tokens[tokens.length - 1]!;
	if (NOT_TITLE_HEADS.has(last)) return false;
	const glueIndex = tokens.findIndex((token) => TITLE_GLUE_WORDS.has(token));
	const head = glueIndex > 0 ? tokens[glueIndex - 1]! : last;
	return TITLE_HEADS.has(head);
}

const TITLE_PREFIX = String.raw`(?:(?:[Aa]s|[Cc]omo|[Dd]ear|[Tt]he|[Aa]n?|[Hh]i|[Hh]ello|[Oo]l[aá]|[Ff]ui|[Ff]oi|[Ss]ou|[Ee]ra|[Ee]stive|[Tt]rabalhei)\s+)+`;
const TITLE_WORD = String.raw`[A-ZÁÉÍÓÚÂÊÔÃÕ][\w&.’'-]*`;
const TITLE_GLUE = String.raw`(?:of|de|do|da|dos|das)`;
const ROLE_CONNECTOR = String.raw`(?:at|@|em|na|no|junto à|junto a)`;

function stripTitlePrefix(title: string): string {
	return title
		.replace(/^(?:as|como|dear|the|an?|hi|hello|ol[aá]|fui|foi|sou|era|estive|trabalhei)\s+/iu, '')
		.trim();
}

const SALUTATION_START = /^(?:dear|hi|hello|ol[aá])\s+/iu;

function roleAtOrgSpans(text: string): Array<{ title: string; org: string }> {
	const out: Array<{ title: string; org: string }> = [];
	const roleAt = new RegExp(
		String.raw`\b(?:${TITLE_PREFIX})?(${TITLE_WORD}(?:\s+${TITLE_GLUE}\s+${TITLE_WORD}|\s+${TITLE_WORD})*)(?:\s+(?:role|position|vaga))?\s+${ROLE_CONNECTOR}\s+`,
		'g'
	);
	let m: RegExpExecArray | null;
	while ((m = roleAt.exec(text))) {
		if (SALUTATION_START.test(m[0])) continue;
		const title = stripTitlePrefix(m[1]?.trim() ?? '');
		const org = takeCapitalizedRun(text, m.index + m[0].length).replace(/[.,;:]+$/u, '');
		if (title && org) out.push({ title, org });
	}
	for (const line of text.split(/[\n.;]+/)) {
		if (!line.includes('·')) continue;
		const parts = line
			.split('·')
			.map((part) => part.trim())
			.filter(Boolean);
		if (parts.length === 2 && parts[0] && parts[1]) {
			out.push({ title: stripTitlePrefix(parts[0]), org: parts[1] });
		}
	}
	return out;
}

function sourceRefsFor(
	phrase: string,
	history: HistoryEntry[],
	matches: (phrase: string, field: string) => boolean,
	kind: 'title' | 'company'
): Set<string> {
	const refs = new Set<string>();
	const seen = new Set<string>();
	for (const entry of history) {
		if (entry.kind !== kind || seen.has(entry.sourceRef)) continue;
		seen.add(entry.sourceRef);
		if (matches(phrase, entry.text)) refs.add(entry.sourceRef);
	}
	return refs;
}

/**
 * Flag when a role+company span is not a real history pair:
 * invented title at a known company, known title at an unmatched/partial company,
 * or title and company taken from two different entries.
 */
function letterViolatesSameEntry(
	text: string,
	history: HistoryEntry[] | undefined,
	vacancyTerms: string[]
): boolean {
	if (!history?.length) return false;
	for (const { title, org } of roleAtOrgSpans(text)) {
		if (!looksLikeJobTitle(title, history, vacancyTerms)) continue;
		if (vacancyOwnsTitle(title, vacancyTerms) && vacancyOwnsOrg(org, vacancyTerms)) continue;
		const titleRefs = sourceRefsFor(title, history, titleMatches, 'title');
		const orgRefs = sourceRefsFor(org, history, orgMatches, 'company');
		if (orgRefs.size && !titleRefs.size) return true;
		if (titleRefs.size && !orgRefs.size) return true;
		if (!titleRefs.size || !orgRefs.size) continue;
		if (![...titleRefs].some((ref) => orgRefs.has(ref))) return true;
	}
	return false;
}

/** A percentage taken from a profile role cannot be assigned to a different named employer. */
function letterMisattributesPercentage(text: string, history: HistoryEntry[]): boolean {
	const roles = history.filter(({ sourceRef }) => /^(?:experience|leadership)\[/.test(sourceRef));
	const profilePercentages = new Set(
		roles.flatMap(({ text }) => metricKeys(text).filter((metric) => metric.endsWith('%')))
	);
	if (!profilePercentages.size) return false;
	for (const sentence of text.split(/\n+|(?<=[.!?])\s+/)) {
		const percentages = metricKeys(sentence).filter((metric) => profilePercentages.has(metric));
		if (!percentages.length) continue;
		const employers = [...new Set(extractOrgMentions(sentence).map(foldLower))];
		if (employers.length !== 1) continue;
		const refs = sourceRefsFor(employers[0]!, roles, orgMatches, 'company');
		if (!refs.size) continue;
		const localMetrics = new Set(
			roles.filter(({ sourceRef }) => refs.has(sourceRef)).flatMap(({ text }) => metricKeys(text))
		);
		if (percentages.some((metric) => !localMetrics.has(metric))) return true;
	}
	return false;
}

/**
 * Claim grounding + optional JobSpec vocabulary overlap.
 * JD wording may appear when employers/dates/metrics stay on the claim allowlist.
 * `factClaims` is candidate history; JobSpec vocab never supports a letter fact.
 * `vacancyTerms` (job title / company / location) may appear in a letter opening.
 * `historyPhrases` is profile history only — job title and company facts never license a skill.
 * `history` flags an invented title at a known company, a known title at a
 * partial/unmatched company, or title + company from two different entries.
 */
export function textLooksGrounded(
	text: string,
	claims: string[],
	vocab: string[] = [],
	factClaims: string[] = claims,
	vacancyTerms: string[] = [],
	historyPhrases: string[] = factClaims,
	history?: HistoryEntry[]
): boolean {
	if (!claims.length && !vocab.length) return true;
	if (hasInventedClaims(text, claims)) return false;
	if (letterViolatesSameEntry(text, history, vacancyTerms)) return false;
	if (history && letterMisattributesPercentage(text, history)) return false;

	const letterRule = vacancyTerms.length > 0 || factClaims !== claims;
	const factHits = countPhraseHits(text, letterRule ? factClaims : claims);
	const vocabHits = countPhraseHits(text, vocab);
	if (hasUnsupportedJobSpecTerms(text, historyPhrases, vocab, vacancyTerms)) {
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

export type GroundedParagraph = { text: string; source: 'llm' | 'draft'; rejected?: string[] };

/**
 * Drop only sentences `hasUnsupportedJobSpecTerms` already flags.
 * Grounded sentences are unchanged. Empty paragraphs are omitted.
 */
export function stripUnsupportedJobSpecSentences(
	paragraphs: readonly string[],
	historyPhrases: string[],
	vocab: string[],
	vacancyTerms: string[] = [],
	openingVacancyTerms?: string[]
): { paragraphs: string[]; dropped: string[] } {
	const dropped: string[] = [];
	const next: string[] = [];
	for (const [index, paragraph] of paragraphs.entries()) {
		const paragraphTerms = index === 0 ? (openingVacancyTerms ?? vacancyTerms) : vacancyTerms;
		const { units, joiner } = splitContentUnits(paragraph);
		const kept: string[] = [];
		for (const unit of units) {
			if (hasUnsupportedJobSpecTerms(unit, historyPhrases, vocab, paragraphTerms)) {
				dropped.push(unit);
				continue;
			}
			kept.push(unit);
		}
		const content = kept
			.join(joiner)
			.replace(/[ \t]+\n/g, '\n')
			.trim();
		if (content) next.push(content);
	}
	return { paragraphs: next, dropped };
}

/** Preserve independently supported sentences before falling back to the deterministic paragraph. */
export function keepDraftParagraphsWhenUngrounded(
	llm: string[],
	draft: string[],
	claims: string[],
	vocab: string[],
	factClaims: string[] = claims,
	vacancyTerms: string[] = [],
	historyPhrases: string[] = factClaims,
	history?: HistoryEntry[],
	sourceCheck?: (text: string) => boolean,
	openingVacancyTerms?: string[]
): GroundedParagraph[] {
	const out: GroundedParagraph[] = [];
	for (let i = 0; i < llm.length; i++) {
		const paragraphTerms = i === 0 ? (openingVacancyTerms ?? vacancyTerms) : vacancyTerms;
		const grounded = (text: string) =>
			(!sourceCheck || sourceCheck(text)) &&
			textLooksGrounded(text, claims, vocab, factClaims, paragraphTerms, historyPhrases, history);
		const candidate = llm[i];
		if (candidate && grounded(candidate)) {
			out.push({ text: candidate, source: 'llm' });
			continue;
		}
		if (candidate && sourceCheck) {
			const { units, joiner } = splitContentUnits(candidate);
			const retained: string[] = [];
			const rejected: string[] = [];
			for (const unit of units) {
				if (sourceCheck(unit)) retained.push(unit);
				else rejected.push(unit.trim());
			}
			const text = retained.join(joiner).trim();
			// A source rejection belongs to its own sentence. The remaining prose
			// must still pass the same grounding check used for a whole paragraph.
			if (text && rejected.length && grounded(text)) {
				out.push({ text, source: 'llm', rejected });
				continue;
			}
		}
		if (candidate && history) {
			const { units, joiner } = splitContentUnits(candidate);
			if (units.length > 1) {
				const retained: string[] = [];
				const rejected: string[] = [];
				for (const unit of units) {
					if (historySupports(unit, history) && grounded(unit)) retained.push(unit);
					else if (unit.trim()) rejected.push(unit.trim());
				}
				const text = retained.join(joiner).trim();
				if (text && rejected.length && grounded(text)) {
					out.push({ text, source: 'llm', rejected });
					continue;
				}
			}
		}
		const prior = draft[i];
		if (prior) out.push({ text: prior, source: 'draft' });
	}
	return out;
}
