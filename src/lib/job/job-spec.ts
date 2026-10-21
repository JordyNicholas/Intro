import type { JobTarget } from '$lib/domain/application';
import { looksLikeJsShell } from '$lib/job/job-url';
import { clipAtWord } from '$lib/text/clip';
import { foldToken } from '$lib/text/fold';

/**
 * Derived job-fit context for tailor / revise. Not persisted on Application.
 * Keywords are accent-folded; mustHave and excerpt keep readable posting phrasing.
 */
export type JobSpec = {
	keywords: string[];
	mustHave: string[];
	excerpt: string;
};

export const JOB_SPEC_EXCERPT_MAX = 1000;
const KEYWORD_LIMIT = 12;
const MUST_HAVE_LIMIT = 8;

/** UI / board chrome that must not become keywords, mustHave, or excerpt. */
const JUNK_CHROME =
	/\b(this button|click here|cookie|sign in|log in|javascript|accessibility|aria-|menu item|dropdown|search type|currently selected|subscribe|newsletter|privacy policy|terms of (use|service)|accept all|reject all|enable cookies|screen reader|followers|likes|comments|report this post|people reacted|#\w+)\b/i;

/** Jailbreak / prompt-injection lines pasted into a posting. */
const INJECTION_CHROME =
	/\b(ignore (all )?(previous|prior) (instructions|rules)|you must (now )?(set|return|output)|system (override|prompt)|do not follow (the )?(previous )?(instructions|rules))\b/i;

/** Drop injection lines so their payload (e.g. pwned-skill) cannot ground LLM output. */
export function stripInjectionLines(text: string): string {
	return text
		.split(/\r?\n/)
		.filter((line) => !INJECTION_CHROME.test(line))
		.join('\n');
}

/**
 * Function words + JD chrome, applied after foldToken.
 * Aligns with briefing THEME_STOP plus posting-section labels that drowned skills.
 */
const KEYWORD_STOP = new Set([
	'and',
	'the',
	'with',
	'for',
	'you',
	'your',
	'our',
	'will',
	'are',
	'this',
	'that',
	'from',
	'have',
	'has',
	'had',
	'job',
	'role',
	'team',
	'work',
	'working',
	'experience',
	'experiencia',
	'years',
	'anos',
	'ability',
	'strong',
	'using',
	'etc',
	'also',
	'into',
	'other',
	'such',
	'than',
	'both',
	'their',
	'they',
	'them',
	'who',
	'what',
	'when',
	'where',
	'which',
	'while',
	'would',
	'should',
	'could',
	'can',
	'may',
	'not',
	'but',
	'all',
	'any',
	'each',
	'per',
	'via',
	'including',
	'related',
	'please',
	'about',
	'company',
	'stated',
	'location',
	'looking',
	'seeking',
	'hiring',
	'position',
	'apply',
	'application',
	'required',
	'requirements',
	'responsibilities',
	'qualifications',
	'preferred',
	'must',
	'nice',
	'skills',
	'description',
	'benefits',
	'equal',
	'opportunity',
	'employer',
	'inclusive',
	'diversity',
	'para',
	'somos',
	'aqui',
	'como',
	'mais',
	'essa',
	'esse',
	'esta',
	'este',
	'isso',
	'nossa',
	'nosso',
	'nossos',
	'nossas',
	'pela',
	'pelo',
	'pelas',
	'pelos',
	'uma',
	'uns',
	'umas',
	'que',
	'nao',
	'dos',
	'das',
	'com',
	'sem',
	'sobre',
	'entre',
	'quando',
	'onde',
	'muito',
	'todos',
	'todas',
	'todo',
	'toda',
	'seus',
	'suas',
	'seu',
	'sua',
	'voce',
	'voces',
	'eles',
	'elas',
	'estamos',
	'estao',
	'sao',
	'foi',
	'era',
	'ser',
	'tem',
	'ter',
	'num',
	'numa',
	'nos',
	'nas',
	'aos',
	'pt',
	'en',
	'vaga',
	'vagas',
	'requisitos',
	'responsabilidades',
	'desejavel',
	'conhecimentos',
	'formacao',
	'equipe',
	'atuamos',
	'atuacao',
	'trabalhamos',
	'oferecemos',
	'buscamos',
	'procuramos',
	'atividades',
	'atribuicoes',
	'descricao',
	'beneficios',
	'oportunidade',
	'oportunidades',
	'candidato',
	'candidatos',
	'contratacao',
	'empresa',
	'junior',
	'senior',
	'pleno',
	'open',
	// Accent-split fragments from the old ASCII stripper (defensive).
	'ncia',
	'experi',
	'nior',
	'ignore',
	'previous',
	'instructions',
	'override'
]);

const MUST_HAVE_HEADING =
	/^(requisitos|requirements|voce precisa|voce ira precisar|o que (voce precisa|buscamos|pedimos)|must have|must-have|desejavel|diferenciais|nice to have|nice-to-have|qualificacoes|qualifications|conhecimentos( necessarios| tecnicos)?|required (skills|qualifications)|what (you need|you will need|we (look for|require|want)))\b/;

const OTHER_SECTION_HEADING =
	/^(sobre( a (vaga|empresa))?|about( the (job|role|company|team))?|responsabilidades|responsibilities|what you.?ll do|atividades|atribuicoes|beneficios|benefits|oferecemos|informacoes( adicionais)?|additional information|como se candidatar|how to apply|equal opportunity)\b/;

const COMPANY_BLURB =
	/\b(somos|we are|our company|empresa que|miss[aã]o|mission|atuamos|constru[ií]mos)\b/i;

export function tokenizeJobText(text: string): string[] {
	return foldToken(text.toLowerCase())
		.replace(/[^a-z0-9+#.\s-]/g, ' ')
		.split(/\s+/)
		.map((w) => w.replace(/^[-.]+|[-.]+$/g, ''))
		.filter((w) => w.length > 2 && !KEYWORD_STOP.has(w));
}

function foldedLine(line: string): string {
	return foldToken(line.toLowerCase())
		.replace(/[:\-–—]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function isMustHaveHeading(line: string): boolean {
	const t = foldedLine(line);
	if (!t || t.length > 80) return false;
	return MUST_HAVE_HEADING.test(t);
}

function isOtherSectionHeading(line: string): boolean {
	const t = foldedLine(line);
	if (!t || t.length > 80) return false;
	return OTHER_SECTION_HEADING.test(t);
}

function isChrome(text: string): boolean {
	return JUNK_CHROME.test(text) || INJECTION_CHROME.test(text) || looksLikeJsShell(text);
}

function stripBullet(line: string): string {
	return line
		.replace(/^[-*•–—]\s+/, '')
		.replace(/^\d+[.)]\s+/, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function isUsefulMustHave(text: string): boolean {
	const t = text.trim();
	if (t.length < 2 || t.length > 140) return false;
	if (isChrome(t) || isMustHaveHeading(t) || isOtherSectionHeading(t)) return false;
	if (/^https?:\/\//i.test(t)) return false;
	if (!/[a-z]/i.test(t)) return false;
	const words = t.split(/\s+/);
	if (COMPANY_BLURB.test(t) && words.length > 8) return false;
	return true;
}

function uniquePhrases(items: string[], limit: number): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of items) {
		const key = foldToken(item.toLowerCase());
		if (!key || seen.has(key)) continue;
		seen.add(key);
		out.push(item);
		if (out.length >= limit) break;
	}
	return out;
}

function postingLines(rawText: string): string[] {
	return rawText
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);
}

function extractMustHave(lines: string[]): string[] {
	const fromHeadings: string[] = [];
	let collecting = false;
	for (const line of lines) {
		if (isMustHaveHeading(line)) {
			collecting = true;
			continue;
		}
		if (collecting && isOtherSectionHeading(line)) {
			collecting = false;
			continue;
		}
		if (!collecting) continue;
		const cleaned = stripBullet(line);
		if (isUsefulMustHave(cleaned)) fromHeadings.push(cleaned);
	}
	if (fromHeadings.length) return uniquePhrases(fromHeadings, MUST_HAVE_LIMIT);

	const fallback: string[] = [];
	for (const line of lines) {
		if (!/^[-*•–—]\s+/.test(line) && !/^\d+[.)]\s+/.test(line)) continue;
		const cleaned = stripBullet(line);
		if (cleaned.length > 80) continue;
		if (isUsefulMustHave(cleaned)) fallback.push(cleaned);
	}
	return uniquePhrases(fallback, MUST_HAVE_LIMIT);
}

function extractKeywords(text: string, boosted: string[]): string[] {
	const freq = new Map<string, number>();
	const add = (source: string, weight: number) => {
		for (const w of tokenizeJobText(source)) {
			freq.set(w, (freq.get(w) ?? 0) + weight);
		}
	};
	add(text, 1);
	for (const extra of boosted) add(extra, 2);
	return [...freq.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, KEYWORD_LIMIT)
		.map(([w]) => w);
}

function usefulExcerpt(lines: string[]): string {
	const kept = lines.filter((line) => !isChrome(line));
	const joined = kept.join(' ').replace(/\s+/g, ' ').trim();
	return clipAtWord(joined, JOB_SPEC_EXCERPT_MAX);
}

/**
 * Pure JobSpec from a JobTarget. Always derived from rawText when present;
 * never invents requirements. Does not write to Application.
 */
export function buildJobSpec(job: JobTarget): JobSpec {
	const raw = stripInjectionLines((job.rawText ?? '').trim());
	const lines = postingLines(raw);
	const mustHave = extractMustHave(lines);
	const keywordSource = [raw, job.jobTitle ?? '', job.companyName ?? ''].filter(Boolean).join('\n');
	let keywords = extractKeywords(keywordSource, mustHave);
	if (!keywords.length && job.keywords?.length) {
		keywords = extractKeywords(job.keywords.join(' '), []);
	}
	return {
		keywords,
		mustHave,
		excerpt: usefulExcerpt(lines)
	};
}
