import { FIT_REVIEW_KEYWORD_MAX, JOBSPEC_MUST_HAVE_MAX } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import {
	profileEvidenceSpans,
	profileHasEvidence,
	type EvidenceRef,
	type EvidenceSection,
	type ProfileEvidenceSpan
} from '$lib/profile/evidence';
import { foldLower, foldToken } from '$lib/text/fold';
import { aliasForms, isRestrictedSkillForm } from '$lib/text/synonyms';
import {
	nonOperationalClause,
	operationalClauses,
	operationalResponsibilityRequested
} from './professional-evidence';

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

/** Generic fragments may be valid standalone terms, but do not prove a larger requirement. */
const PARTIAL_STOP = new Set([
	'ability',
	'advanced',
	'basic',
	'strong',
	'solid',
	'proven',
	'proficiency',
	'knowledge',
	'familiarity',
	'hands-on',
	'using',
	'including',
	'such',
	'multiple',
	'new',
	'relic',
	'model',
	'week',
	'times',
	'work',
	'tools',
	'skills',
	'solutions',
	'technical',
	'software',
	'practices',
	'code',
	'codigo',
	'praticas',
	'capacidade',
	'avancado',
	'avancada',
	'basico',
	'basica',
	'solido',
	'solida',
	'conhecimento',
	'familiaridade',
	'novo',
	'nova',
	'modelo',
	'semana',
	'vezes',
	'trabalho',
	'ferramentas',
	'solucoes',
	'tecnico',
	'tecnica'
]);

const CLAUSE_BREAK = /[;!?\r\n]+|\.(?=\s|$)|\b(?:but|however|mas|por[eé]m)\b/gi;
const NEGATED_PREFIX =
	/\b(?:no (?:direct |prior |practical |professional |hands-on )?(?:experience|exposure|knowledge|use)\b|never|without|not(?!\s+only\b)|didn['’]t|haven['’]t|don['’]t|nunca|sem|nao(?!\s+(?:so|apenas)\b))\b/;
const NEGATED_SUFFIX =
	/^\s*(?:[:–—-]\s*)?(?:no (?:practical )?experience\b|sem experiencia\b|(?:(?:is|was|were|are|foi|era|eram|e)\s+)?(?:not|never|nao|nunca)\s+(?:used|included|supported|developed|installed|usad[oa]s?|utilizad[oa]s?|incluid[oa]s?|adotad[oa]s?)\b)/;
const LANGUAGE =
	/\b(?:english|ingles|portuguese|portugues|spanish|espanhol|french|frances|german|alemao|italian|italiano|japanese|japones|chinese|chines|mandarin|mandarim)\b/g;
const LANGUAGE_GROUPS = [
	['english', 'ingles'],
	['portuguese', 'portugues'],
	['spanish', 'espanhol'],
	['french', 'frances'],
	['german', 'alemao'],
	['italian', 'italiano'],
	['japanese', 'japones'],
	['chinese', 'chines'],
	['mandarin', 'mandarim']
];
const CEFR_LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
const LANGUAGE_LEVEL =
	/\b(?:[abc][12]|advanced|avancad[oa]|fluent|fluente|native|nativ[oa]|professional|profissional|intermediate|intermediari[oa]|basic|basic[oa]|beginner|iniciante)\b/;
const LOW_LANGUAGE_LEVEL =
	/^(?:a[12]|b[12]|basic|basic[oa]|beginner|iniciante|intermediate|intermediari[oa])$/;
const HIGH_LANGUAGE_LEVEL = /^(?:advanced|avancad[oa]|fluent|fluente|native|nativ[oa])$/;
const DEGREE_REQUIREMENT =
	/\b(?:bachelor(?:['’]s)?(?: degree)?|university degree|college degree|bacharelado|graduacao|ensino superior)\b/;
const DEGREE_LABEL =
	/\b(?:bachelor(?:['’]s)?|bacharel(?:ado)?|graduacao|licenciatura|b\.?(?:sc|s|a)\.?)(?=\s|$|[,:])/;

// Domain translations are used only to locate literal partial evidence, not as proof.
const PARTIAL_EQUIVALENTS: Record<string, string[]> = {
	testing: ['tests', 'testes', 'teste', 'testagem'],
	tests: ['testing', 'testes', 'teste', 'testagem'],
	testes: ['testing', 'tests', 'teste', 'testagem'],
	integration: ['integracao'],
	integracao: ['integration']
};
const AWS_ONLY_REQUIREMENT =
	/^(?:(?:(?:demonstrated|hands-on|practical) )?experience (?:with|in)|experiencia (?:pratica )?(?:com|em))?\s*(?:aws serverless(?: (?:solutions|architecture|architectures))?|serverless (?:solutions|architectures?) (?:within|in|on) (?:the )?aws(?: ecosystem)?|(?:solucoes|arquiteturas?) serverless (?:na|no ecossistema) aws)[.!;]?$/;
const WORK_ACTION =
	/\b(?:built|designed|architected|implemented|developed|delivered|deployed|maintained|operated|migrated|construi|desenhei|projetei|implementei|desenvolvi|entreguei|operei|migrei|desenvolvimento|implementacao|migracao|manutencao)\b/;

function scopedAwsWork(text: string, term: string, ref: EvidenceRef): boolean {
	const clause = foldLower(text);
	return (
		ref.section === 'experience' &&
		ref.subIndex !== undefined &&
		AWS_ONLY_REQUIREMENT.test(term) &&
		WORK_ACTION.test(clause) &&
		/\b(?:aws serverless|serverless (?:(?:solutions|services|architectures?|solucoes|servicos|arquiteturas?) )?(?:on|in|with|na|em) aws)\b/.test(
			clause
		) &&
		!NEGATED_PREFIX.test(clause) &&
		!/\bno\s+(?:aws|serverless)\b/.test(clause)
	);
}

const RELATED_DATABASE_REQUIREMENT =
	/^(?:sql and nosql(?: databases?)?|(?:bancos(?: de dados)? )?sql e nosql)$/;
const RELATED_CLOUD_REQUIREMENT = /^(?:distributed systems and aws|sistemas distribuidos e aws)$/;
const AWS_SERVERLESS_PROOF_REQUEST =
	/^(?:hands-on aws serverless experience|experiencia pratica com arquitetura serverless na aws)$/;
const RELATIONAL_ENGINE = /\b(?:postgresql|mysql|mariadb)\b/;
const AURORA =
	/\b(?:amazon aurora|aurora postgresql|postgresql(?:\s*\([\d.\s]+(?:para|to)[\d.\s]+\))?\s+(?:em|on|in|with)\s+aurora)\b/;
const AWS_WORKFLOW = /\bstep functions\b/;
const LAMBDA = /\blambda\b/;
const MORE_WORK_ACTIONS =
	/\b(?:led|upgraded|automat(?:ed|ing|izou|izando)|lider(?:ei|ou)|atualiz(?:ei|ou|acao)|reduz(?:i|iu)|cut)\b/;
const NON_PRODUCTION_PROOF_CONTEXT =
	/\b(?:coursework|training|tutorial|demo|simulation|simulated|curso|treinamento|simulacao|simulei|demonstracao)\b/;
const NO_SERVICE_INTERRUPTION = /\b(?:without|sem) (?:downtime|indisponibilidade|interrupcao)\b/g;
const NEGATED_SERVICE =
	/\b(?:without|sem|no)\s+(?:lambda|step functions|postgresql|mysql|aurora|aws)\b/;

/** Recognize partial components only from an affirmative, role-owned accomplishment. */
function relatedTechnicalWork(text: string, term: string, ref: EvidenceRef): boolean {
	if (ref.section !== 'experience' || ref.subIndex === undefined) return false;
	const database = RELATED_DATABASE_REQUIREMENT.test(term);
	const cloud = RELATED_CLOUD_REQUIREMENT.test(term);
	const serverless = AWS_SERVERLESS_PROOF_REQUEST.test(term);
	if (!database && !cloud && !serverless) return false;
	const clause = foldLower(text);
	if (
		(!WORK_ACTION.test(clause) && !MORE_WORK_ACTIONS.test(clause)) ||
		NEGATED_PREFIX.test(clause.replace(NO_SERVICE_INTERRUPTION, '')) ||
		NEGATED_SERVICE.test(clause) ||
		NON_PRODUCTION_PROOF_CONTEXT.test(clause)
	)
		return false;
	const lambdaWorkflow = AWS_WORKFLOW.test(clause) && LAMBDA.test(clause);
	// A managed relational database is not NoSQL; a cloud service does not
	// establish the distributed-systems half or any required depth of ownership.
	if (database) return RELATIONAL_ENGINE.test(clause);
	if (cloud) return AURORA.test(clause) || lambdaWorkflow;
	return lambdaWorkflow;
}

function* clauses(text: string) {
	let start = 0;
	for (const match of text.matchAll(CLAUSE_BREAK)) {
		yield { text: text.slice(start, match.index), start };
		start = match.index + match[0].length;
	}
	yield { text: text.slice(start), start };
}

function isAffirmative(text: string, hit: { start: number; end: number }): boolean {
	const prefix = foldLower(text.slice(0, hit.start));
	const suffix = foldLower(text.slice(hit.end));
	const bareNo = /\bno\s*$/.exec(prefix);
	if (NEGATED_PREFIX.test(prefix) || NEGATED_SUFFIX.test(suffix)) return false;
	if (!bareNo) return true;
	// PT-BR “no Tableau” can mean “in Tableau”. Infer from the source clause,
	// not the UI/draft language or the tool name, and leave bare labels ambiguous.
	const context = `${prefix.slice(0, bareNo.index)} ${suffix}`;
	return (
		/\b(?:usou|usava|montou|criou|trabalhou|implementou|desenvolveu|atualizou|automatizou|usei|trabalhei)\b/.test(
			context
		) ||
		new Set(context.match(/\b(?:um|uma|para|com|na|nas|nos|pelo|pela|das|dos|porem)\b/g)).size >= 2
	);
}

// Schedules are commitments, not skills inferred from a token like "hours".
const WORK_WINDOW = /\b(?:(?:us )?business hours|horario comercial(?: dos eua)?)\b/;
const WORK_WINDOW_REQUIREMENT =
	/^(?:(?:availability (?:during|for)|disponibilidade (?:no|em)) )?(?:(?:us )?business hours|horario comercial(?: dos eua)?)$/;
const CURRENT_WORK_WINDOW =
	/^(?:(?:i am |currently )?available (?:to work |during |for )|(?:estou )?disponivel (?:para trabalhar )?(?:no |em ))((?:us )?business hours|horario comercial(?: dos eua)?)$/;

function normalizeWorkWindow(text: string) {
	return foldLower(text)
		.replace(/\bu\.s\.(?=\s|$)/g, 'us')
		.replace(/[.!?]+$/, '')
		.trim()
		.replace(/\s+/g, ' ');
}

function workWindowMatch(
	span: ProfileEvidenceSpan,
	requirement: string,
	window: string
): SpanHit | null {
	if (span.ref.section === 'languages') {
		const language = languageMatch(span.text, requirement);
		// Proficiency alone cannot confirm a schedule in a combined requirement.
		return language && { ...language, coverage: 'partial' };
	}
	// Only a current, affirmative statement for the same window is evidence.
	if (span.ref.section !== 'summary') return null;
	const current = CURRENT_WORK_WINDOW.exec(normalizeWorkWindow(span.text));
	if (current?.[1] !== window) return null;
	return {
		matchedBy: 'folded',
		start: 0,
		end: span.text.length,
		coverage: WORK_WINDOW_REQUIREMENT.test(requirement) ? 'full' : 'partial'
	};
}

const HYBRID_WORK =
	/^(?:hybrid (?:work(?:ing)?|schedule|arrangement)|trabalho hibrido|regime hibrido)\b/;
const HYBRID_MODEL = /^(?:hybrid model|modelo hibrido)\b/;
const AVAILABILITY_LABEL =
	/^(?:availability (?:to work(?: in a)?|for)|disponibilidade para(?: trabalhar em)?) /;
const AVAILABLE_FOR =
	/^(?:(?:i am |currently )?available (?:to work(?: in a)?|for)|(?:estou )?disponivel para(?: trabalhar em)?) /;

function hybridWorkRequirement(normalized: string): string | null {
	const work = normalized.replace(AVAILABILITY_LABEL, '');
	return HYBRID_WORK.test(work) || (work !== normalized && HYBRID_MODEL.test(work)) ? work : null;
}

function hybridWorkMatch(span: ProfileEvidenceSpan, requirement: string): SpanHit | null {
	if (span.ref.section !== 'summary') return null;
	const current = normalizeWorkWindow(span.text);
	// A project or location can describe the past. Only an explicit current
	// commitment for the whole requested arrangement can support this row.
	if (!AVAILABLE_FOR.test(current) || current.replace(AVAILABLE_FOR, '') !== requirement)
		return null;
	return { matchedBy: 'folded', start: 0, end: span.text.length, coverage: 'full' };
}

function languageGroup(word: string): number {
	return LANGUAGE_GROUPS.findIndex((aliases) => aliases.includes(word));
}

function languageMatch(span: string, term: string): SpanHit | null {
	const wanted = [...foldLower(term).matchAll(LANGUAGE)];
	if (wanted.length !== 1) return null;
	const desiredLevel = LANGUAGE_LEVEL.exec(foldLower(term))?.[0];
	const desiredGroup = languageGroup(wanted[0]![0]);
	let partial: SpanHit | null = null;

	// Levels belong to a named entry. A neighboring language's level never transfers.
	for (const entry of clauses(span)) {
		const names = [...foldLower(entry.text).matchAll(LANGUAGE)];
		// A comma, slash or conjunction may put two languages together. Without an
		// unambiguous boundary, this profile field is not level evidence.
		if (names.length !== 1 || languageGroup(names[0]![0]) !== desiredGroup) continue;
		const start = entry.start + (entry.text.match(/^\s*/)?.[0].length ?? 0);
		const end = entry.start + entry.text.trimEnd().length;
		if (
			!isAffirmative(entry.text, {
				start: names[0]!.index,
				end: names[0]!.index + names[0]![0].length
			})
		)
			continue;
		const foundLevel = LANGUAGE_LEVEL.exec(foldLower(entry.text))?.[0];
		const desiredCefr = CEFR_LEVELS.indexOf(desiredLevel ?? '');
		const observedCefr = CEFR_LEVELS.indexOf(foundLevel ?? '');
		if (desiredCefr >= 0 && observedCefr >= 0 && observedCefr < desiredCefr) continue;
		if (
			desiredLevel &&
			HIGH_LANGUAGE_LEVEL.test(desiredLevel) &&
			foundLevel &&
			LOW_LANGUAGE_LEVEL.test(foundLevel)
		)
			continue;
		const full =
			!desiredLevel ||
			desiredLevel === foundLevel ||
			(desiredCefr >= 0 && observedCefr >= desiredCefr) ||
			(/^(?:advanced|avancad[oa])$/.test(desiredLevel ?? '') &&
				/^(?:advanced|avancad[oa]|fluent|fluente|native|nativ[oa])$/.test(foundLevel ?? ''));
		const hit: SpanHit = { matchedBy: 'folded', start, end, coverage: full ? 'full' : 'partial' };
		if (full) return hit;
		partial ??= hit;
	}
	return partial;
}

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
	strength?: number;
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
	for (const form of [...aliasForms(needle.raw), ...(PARTIAL_EQUIVALENTS[needle.folded] ?? [])]) {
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

function matchClause(spanText: string, term: string, section: EvidenceSection): SpanHit | null {
	const hay = tokenize(spanText);
	if (!hay.length) return null;

	if (formAllowed(term, section)) {
		const full = phraseHit(hay, term);
		if (
			full &&
			isAffirmative(spanText, full) &&
			!quoteIsStop(spanText, full.start, full.end, term)
		) {
			return { ...full, coverage: 'full' };
		}
	}

	for (const form of aliasForms(term)) {
		if (!formAllowed(form, section)) continue;
		const aliased = phraseHit(hay, form);
		if (
			aliased &&
			isAffirmative(spanText, aliased) &&
			!quoteIsStop(spanText, aliased.start, aliased.end, term)
		) {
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
	const hits = needed
		.filter((token) => !PARTIAL_STOP.has(token.folded))
		.map((token) => findNeedle(hay, token, section))
		.filter((token): token is TextToken => token !== null && isAffirmative(spanText, token));
	if (!hits.length) return null;
	const start = Math.min(...hits.map((token) => token.start));
	const end = Math.max(...hits.map((token) => token.end));
	if (quoteIsStop(spanText, start, end, term)) return null;
	return { matchedBy: 'folded', start, end, coverage: 'partial', strength: hits.length };
}

function matchSpan(
	span: ProfileEvidenceSpan,
	term: string,
	normalizedTerm: string,
	scheduling: { requirement: string; window: string } | undefined,
	hybridWork: string | null
): SpanHit | null {
	const { text, ref } = span;
	// An employer, school or issuer name is useful citation context, not a skill assertion.
	if (/\.(?:company|school|issuer)$/.test(ref.path)) return null;
	if (scheduling) return workWindowMatch(span, scheduling.requirement, scheduling.window);
	if (hybridWork) return hybridWorkMatch(span, hybridWork);
	if (LANGUAGE_LEVEL.test(normalizedTerm) && [...normalizedTerm.matchAll(LANGUAGE)].length) {
		return ref.section === 'languages' ? languageMatch(text, term) : null;
	}
	if (DEGREE_REQUIREMENT.test(normalizedTerm)) {
		return ref.section === 'education' &&
			ref.path.endsWith('.degree') &&
			DEGREE_LABEL.test(foldLower(text))
			? { matchedBy: 'folded', start: 0, end: text.length, coverage: 'partial' }
			: null;
	}
	let partial: SpanHit | null = null;
	const professional = operationalResponsibilityRequested(normalizedTerm);
	const entries = professional
		? [...clauses(text)].flatMap((entry) => [...operationalClauses(entry.text, entry.start)])
		: clauses(text);
	for (const entry of entries) {
		if (professional && nonOperationalClause(entry.text)) continue;
		if (scopedAwsWork(entry.text, normalizedTerm, ref)) {
			const start = entry.start + (entry.text.match(/^\s*/)?.[0].length ?? 0);
			return {
				matchedBy: 'folded',
				start,
				end: entry.start + entry.text.trimEnd().length,
				coverage: 'full'
			};
		}
		const direct = matchClause(entry.text, term, ref.section);
		const found =
			direct?.coverage === 'full' || !relatedTechnicalWork(entry.text, normalizedTerm, ref)
				? direct
				: {
						matchedBy: 'folded' as const,
						start: entry.text.match(/^\s*/)?.[0].length ?? 0,
						end: entry.text.trimEnd().length,
						coverage: 'partial' as const,
						strength: 2
					};
		if (!found) continue;
		const hit = { ...found, start: entry.start + found.start, end: entry.start + found.end };
		if (hit.coverage === 'full') return hit;
		const context = entry.text.trim();
		// Keep role-owned receipts useful without importing neighboring negated claims.
		if (
			ref.subIndex !== undefined &&
			context.length <= 220 &&
			!NEGATED_PREFIX.test(foldLower(context))
		) {
			hit.start = entry.start + (entry.text.match(/^\s*/)?.[0].length ?? 0);
			hit.end = hit.start + context.length;
		}
		if (!partial || (hit.strength ?? 0) > (partial.strength ?? 0)) partial = hit;
	}
	return partial;
}

function evidenceRank(evidence: FitEvidence): number {
	if (evidence.ref.section === 'experience' || evidence.ref.section === 'leadership') {
		return evidence.ref.subIndex === undefined ? 1 : 0;
	}
	return evidence.ref.section === 'headline' || evidence.ref.section === 'summary' ? 2 : 1;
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

function buildItem(
	term: string,
	origin: FitOrigin,
	index: number,
	spans: ProfileEvidenceSpan[]
): FitItem {
	const normalizedTerm = foldLower(term);
	const requirement = normalizeWorkWindow(term);
	const window = WORK_WINDOW.exec(requirement)?.[0];
	const scheduling = window ? { requirement, window } : undefined;
	const hybrid = hybridWorkRequirement(requirement);
	const fullHits: FitEvidence[] = [];
	const partialHits: Array<{ evidence: FitEvidence; strength: number }> = [];
	for (const span of spans) {
		const hit = matchSpan(span, term, normalizedTerm, scheduling, hybrid);
		if (!hit) continue;
		const evidence = toEvidence(span.text, span.ref, hit);
		if (hit.coverage === 'full') fullHits.push(evidence);
		else partialHits.push({ evidence, strength: hit.strength ?? 0 });
	}

	if (fullHits.length) {
		return {
			id: `${origin}:${index}`,
			term,
			origin,
			status: 'evidenced',
			evidence: fullHits
				.sort((a, b) => evidenceRank(a) - evidenceRank(b))
				.slice(0, FIT_EVIDENCE_MAX),
			evidenceTotal: fullHits.length
		};
	}
	if (partialHits.length) {
		return {
			id: `${origin}:${index}`,
			term,
			origin,
			status: 'weak',
			evidence: partialHits
				.sort(
					(a, b) => b.strength - a.strength || evidenceRank(a.evidence) - evidenceRank(b.evidence)
				)
				.slice(0, FIT_EVIDENCE_MAX)
				.map(({ evidence }) => evidence),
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
 * A contiguous affirmative phrase or an explicit language level can provide evidence.
 * Related tokens alone can suggest a partial match, not prove the whole requirement.
 * The strongest literal receipts are ranked ahead of repeated summary mentions.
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
		input.spec.keywords.filter((term) => !PARTIAL_STOP.has(foldLower(term.trim()))),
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
	const spans = profileEvidenceSpans(input.profile);
	mustHave.forEach((term, index) => items.push(buildItem(term, 'mustHave', index, spans)));
	keywords.forEach((term, index) => items.push(buildItem(term, 'keyword', index, spans)));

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
