import {
	FIT_REVIEW_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	type JobTarget
} from '$lib/domain/application';
import { looksLikeJsShell } from '$lib/job/job-url';
import { clipAtWord } from '$lib/text/clip';
import { foldToken } from '$lib/text/fold';
import type { PostingQuote, RequirementPriority } from '$lib/retrieval/contracts';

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
const KEYWORD_LIMIT = FIT_REVIEW_KEYWORD_MAX;

/** UI / board chrome that must not become keywords, mustHave, or excerpt. */
const JUNK_CHROME =
	/\b(this button|click here|cookie|sign in|log in|accessibility|aria-|menu item|dropdown|search type|currently selected|subscribe|newsletter|privacy policy|terms of (use|service)|accept all|reject all|enable cookies|screen reader|followers|likes|comments|report this post|people reacted|#\w+)\b/i;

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
	/^(?:(?:minimum|basic|essential|mandatory) (?:requirements|qualifications)|(?:requirements|qualifications)(?: (?:for (?:the role|this role)|required))?|required(?: (?:skills|qualifications|experience))?|also required|(?:skills|qualifications|experience) you (?:will )?need|must have|what (?:you need|you will need|we (?:look for|require|want))|what do you need to be successful in (?:this|the) role\??|requisitos(?: (?:minimos|obrigatorios|necessarios|e qualificacoes))?|qualificacoes(?: (?:minimas|obrigatorias))?|conhecimentos(?: (?:necessarios|tecnicos))?|voce (?:precisa|ira precisar)(?: (?:ter|saber))?|o que (?:voce precisa(?: (?:ter|saber))?|buscamos|pedimos))$/;

const PREFERRED_HEADING =
	/^(?:(?:preferred|desired|optional) (?:skills|qualifications|requirements|experience)|preferred|what makes you stand out|nice to have(?:s)?|bonus(?: points)?|desejave(?:l|is)|diferencia(?:l|is)(?: (?:desejaveis|da vaga))?|(?:requisitos|qualificacoes|conhecimentos) desejaveis|sera um diferencial)$/;

const OTHER_SECTION_HEADING =
	/^(?:sobre(?: a (?:vaga|empresa))?|about(?: the (?:job|role|company|team|position))?|(?:principais )?responsabilidades(?: e atribuicoes)?|(?:main |key |primary )?responsibilities|what you.?ll do|atividades|atribuicoes|beneficios|(?:our )?(?:main )?benefits|(?:our )?recruitment process|oferecemos|informacoes(?: adicionais)?|additional information|como se candidatar|how to apply|equal opportunity)$/;

const BULLET_PREFIX = /^(?:[-*•–—]\s+|\d+[.)]\s+)/;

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

type PostingSection = 'required' | 'preferred' | 'other';

function heading(line: string): { section: PostingSection; value: string } | undefined {
	const text = line.replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '');
	const separator = /[:：]|\s+[–—]\s+/.exec(text);
	const key = foldedLine(separator ? text.slice(0, separator.index) : text);
	const value = separator ? text.slice(separator.index + separator[0].length) : '';
	const section = MUST_HAVE_HEADING.test(key)
		? 'required'
		: PREFERRED_HEADING.test(key)
			? 'preferred'
			: OTHER_SECTION_HEADING.test(key)
				? 'other'
				: null;
	return section ? { section, value: value.trim() } : undefined;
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
	if (t.length < 2) return false;
	if (isChrome(t) || heading(t)) return false;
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

// Explicit requirement boundaries are stronger than a model's classification.
export function hasExplicitRequirementSections(rawText: string): boolean {
	return postingLines(stripInjectionLines(rawText)).some((line) => {
		const type = heading(line)?.section;
		return type === 'required' || type === 'preferred';
	});
}

/**
 * Recover only unambiguous literal Fit labels, independently of the saved
 * JobSpec classification. A section is not a semantic interpretation of
 * arbitrary prose: unknown headings, clipped/normalized terms, inline
 * contradictions and repeated occurrences remain unanchored.
 */
export function literalPostingQuotes(rawText: string, labels: ReadonlySet<string>): PostingQuote[] {
	// Provenance is optional; do not scan or duplicate unbounded imported text.
	if (!labels.size || rawText.length > 250_000) return [];
	const foldedSource = foldToken(rawText.toLowerCase());
	const quotes: PostingQuote[] = [];
	let section: RequirementPriority | undefined;
	let bulletIndent: number | undefined;
	let offset = 0;
	const add = (quote: string, start: number, priority: RequirementPriority) => {
		if (!labels.has(quote) || !isUsefulMustHave(quote)) return;
		const folded = foldToken(quote.toLowerCase());
		if (!folded || foldedSource.indexOf(folded) !== foldedSource.lastIndexOf(folded)) return;
		// A heading cannot override a contradictory qualifier in its own payload.
		if (
			priority === 'required' &&
			/\b(?:not required|not mandatory|optional|preferred|nice to have|a plus|desirable|nao obrigatori[oa]s?|nao exigid[oa]s?|opciona(?:l|is)|desejave(?:l|is)|diferencia(?:l|is))\b/.test(
				folded
			)
		)
			return;
		if (
			priority === 'preferred' &&
			/\b(?:must|required|mandatory|obrigatori[oa]s?|necessari[oa]s?)\b/.test(folded)
		)
			return;
		if (rawText.slice(start, start + quote.length) !== quote) return;
		quotes.push({ quote, start, end: start + quote.length, priority });
	};
	// Keep UTF-16 offsets in the original bytes' decoded text, including CRLF.
	const lines = rawText.split(/(\r\n|\r|\n)/);
	for (let index = 0; index < lines.length; index += 2) {
		const original = lines[index]!;
		const lineOffset = offset;
		offset += original.length + (lines[index + 1]?.length ?? 0);
		const line = original.trim();
		if (!line) continue;
		const indent = original.length - original.trimStart().length;
		if (isChrome(line.replace(/^#{1,6}\s+/, ''))) {
			// Never let a suspicious heading establish a source classification.
			section = undefined;
			bulletIndent = undefined;
			continue;
		}
		const marker = BULLET_PREFIX.exec(line);
		const payload = marker ? line.slice(marker[0].length).trim() : line;
		const header = heading(payload);
		if (header) {
			section = header.section === 'other' ? 'context' : header.section;
			bulletIndent = undefined;
			if (header.value && payload.endsWith(header.value)) {
				add(header.value, lineOffset + indent + line.length - header.value.length, section);
			}
			continue;
		}
		// Only explicit list items under a recognized section inherit its priority.
		// Flattened career-page text often loses list markers. Keep a full exact
		// matching line as context only, never fabricate a required/preferred
		// classification from an indistinguishable unmarked heading or list.
		if (
			!marker &&
			section &&
			labels.has(payload) &&
			isUsefulMustHave(payload) &&
			!/^#{1,6}(?:\s|$)/.test(payload) &&
			!/[:：]$/.test(payload)
		) {
			add(payload, lineOffset + indent, 'context');
			section = 'context';
			bulletIndent = undefined;
			continue;
		}
		// Unknown unmarked text/headings or nested lists may start another section.
		if (!marker || /^#{1,6}(?:\s|$)/.test(payload) || /[:：]$/.test(payload)) {
			section = undefined;
			bulletIndent = undefined;
			continue;
		}
		if (!section) continue;
		if (bulletIndent !== undefined && indent !== bulletIndent) {
			section = undefined;
			bulletIndent = undefined;
			continue;
		}
		bulletIndent = indent;
		add(payload, lineOffset + indent + line.length - payload.length, section);
	}
	return quotes;
}

function extractMustHave(lines: string[]): string[] {
	const required: string[] = [];
	const fallback: string[] = [];
	let section: PostingSection | undefined;
	let sawRequired = false;
	for (const line of lines) {
		if (isChrome(line.replace(/^#{1,6}\s+/, ''))) continue;
		const header = heading(line);
		if (header) {
			section = header.section;
			sawRequired ||= section === 'required';
			if (section === 'required' && isUsefulMustHave(header.value)) required.push(header.value);
			continue;
		}
		if (/^#{1,6}(?:\s|$)/.test(line)) {
			section = 'other';
			continue;
		}
		const cleaned = stripBullet(line);
		if (!isUsefulMustHave(cleaned)) continue;
		if (section === 'required') required.push(cleaned);
		if (!section && BULLET_PREFIX.test(line) && cleaned.length <= 80) fallback.push(cleaned);
	}
	return uniquePhrases(
		(sawRequired ? required : fallback).map((text) => clipAtWord(text, JOBSPEC_MUST_HAVE_CHARS)),
		JOBSPEC_MUST_HAVE_MAX
	);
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
	const keywordSource = [...lines, job.jobTitle ?? '', job.companyName ?? '']
		.map((line) => line.replace(/^#{1,6}\s+/, ''))
		.filter((line) => !isChrome(line))
		.join('\n');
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
