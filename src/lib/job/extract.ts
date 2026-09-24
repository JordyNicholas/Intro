import { cryptoRandomId } from '$lib/domain/profile';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyJobTarget } from '$lib/domain/application';
import { clipAtWord } from '$lib/text/clip';
import { companyFromJobUrl, looksLikeJsShell, titleFromJobUrl } from '$lib/job/job-url';

const TITLE_HINTS = /(?:job title|position|role)\s*[:\-–—]\s*(.+)/i;

const STOP = new Set([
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
	'job',
	'role',
	'team',
	'work',
	'experience',
	'years',
	'ability',
	'strong',
	'using',
	'etc',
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
	'pela',
	'pelo',
	'uma',
	'que'
]);

/**
 * Whole words only. Substring cues treated "followers" as "we".
 * Portuguese cues so a PT about/ethics page can yield a real claim.
 */
const COMPANY_CUE =
	/\b(we|our|company|mission|product|customers|founded|team|building|somos|nossa|nosso|nossos|nossas|empresa|miss[aã]o|produto|clientes|fundad[oa]|equipe|constru[ií]mos|oferecemos|atuamos|trabalhamos|compromisso|valores|integridade)\b/i;

/** UI / chrome phrases that should never become company facts. */
const JUNK_FACT =
	/\b(this button|click here|cookie|sign in|log in|javascript|accessibility|aria-|menu item|dropdown|search type|currently selected|subscribe|newsletter|privacy policy|terms of (use|service)|accept all|reject all|enable cookies|screen reader|followers|likes|comments|report this post|people reacted|#\w+)\b/i;

/** Semicolon benefit menus are not a company narrative. */
function isBenefitsBlob(text: string): boolean {
	const semis = (text.match(/;/g) ?? []).length;
	return (
		semis >= 3 && /assist[eê]ncia|benef[ií]cio|seguro de vida|vale[- ]refei|odontol/i.test(text)
	);
}

function firstNonEmpty(...vals: (string | undefined)[]): string | undefined {
	for (const v of vals) {
		const t = v?.trim();
		if (t) return t;
	}
	return undefined;
}

function extractKeywords(text: string): string[] {
	const words = text
		.toLowerCase()
		.replace(/[^a-z0-9+#.\s-]/g, ' ')
		.split(/\s+/)
		.filter((w) => w.length > 2 && !STOP.has(w));
	const freq = new Map<string, number>();
	for (const w of words) freq.set(w, (freq.get(w) ?? 0) + 1);
	return [...freq.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 12)
		.map(([w]) => w);
}

function looksLikeTitle(line: string): boolean {
	const t = line.trim();
	if (t.length < 4 || t.length > 80) return false;
	if (JUNK_FACT.test(t) || looksLikeJsShell(t)) return false;
	if (/[.!?]$/.test(t)) return false;
	const words = t.split(/\s+/);
	if (words.length > 12) return false;
	if (COMPANY_CUE.test(t) && words.length > 5) return false;
	return true;
}

function isUsefulClaim(text: string): boolean {
	const t = text.trim();
	if (t.length < 24 || t.length > 220) return false;
	if (JUNK_FACT.test(t) || isBenefitsBlob(t)) return false;
	if (/^https?:\/\//i.test(t)) return false;
	if ((t.match(/\|/g) ?? []).length >= 3) return false;
	return /[a-z]/i.test(t);
}

/**
 * Deterministic job post → JobTarget (URL or paste).
 */
export function extractJobFromText(
	rawText: string,
	options: { source: 'url' | 'paste'; url?: string }
): JobTarget {
	const text = rawText.replace(/\r\n/g, '\n').trim();
	const lines = text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);

	let jobTitle: string | undefined;
	let companyName: string | undefined;
	let location: string | undefined;

	const titleLine = lines.find((l) => TITLE_HINTS.test(l));
	if (titleLine) jobTitle = titleLine.match(TITLE_HINTS)?.[1]?.trim();

	const companyLine = lines.find((l) => /^(company|employer)\s*[:-]/i.test(l));
	if (companyLine) {
		companyName = companyLine
			.split(/[:\-–—]/)
			.slice(1)
			.join(':')
			.trim();
	}

	// A real title line beats the URL slug. A JavaScript shell does not.
	if (!jobTitle && !looksLikeJsShell(text) && lines[0] && looksLikeTitle(lines[0])) {
		jobTitle = lines[0];
	}

	for (const line of lines.slice(0, 12)) {
		if (!companyName && / at | @ /i.test(line) && line.length < 120) {
			const m = line.match(/\s(?:at|@)\s+(.+)$/i);
			if (m) companyName = m[1].replace(/\s+[|·].*$/, '').trim();
		}
		if (!location && /(remote|hybrid|onsite|são paulo|sao paulo|london|new york)/i.test(line)) {
			location = line.length < 80 ? line : undefined;
		}
	}

	if (!jobTitle) jobTitle = titleFromJobUrl(options.url);
	if (!companyName) companyName = companyFromJobUrl(options.url);

	// meta "Company — Role"
	if (!companyName && jobTitle && /[—|]/.test(jobTitle)) {
		const parts = jobTitle.split(/\s*[—|]\s*/);
		if (parts.length >= 2) {
			companyName = parts[0];
			jobTitle = parts.slice(1).join(' — ');
		}
	}

	return emptyJobTarget({
		source: options.source,
		url: options.url,
		rawText: text,
		jobTitle: firstNonEmpty(jobTitle),
		companyName: firstNonEmpty(companyName),
		location: firstNonEmpty(location),
		keywords: (() => {
			const fromText = extractKeywords(text);
			if (fromText.length) return fromText;
			return jobTitle ? extractKeywords(jobTitle) : [];
		})()
	});
}

export function factsFromJob(job: JobTarget): CompanyFact[] {
	const facts: CompanyFact[] = [];
	if (job.companyName && !JUNK_FACT.test(job.companyName)) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Company: ${job.companyName}`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed',
			via: 'deterministic'
		});
	}
	if (job.jobTitle && !JUNK_FACT.test(job.jobTitle)) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Role: ${job.jobTitle}`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed',
			via: 'deterministic'
		});
	}
	if (job.location && !JUNK_FACT.test(job.location)) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Location: ${job.location}`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed',
			via: 'deterministic'
		});
	}
	// Short blurb — only if it looks like real company/role copy
	const para = job.rawText
		.split(/\n\s*\n/)
		.map((p) => p.replace(/\s+/g, ' ').trim())
		.find((p) => isUsefulClaim(p.slice(0, 220)) && COMPANY_CUE.test(p) && !isBenefitsBlob(p));
	if (para) {
		facts.push({
			id: cryptoRandomId(),
			claim: clipAtWord(para, 200),
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed',
			via: 'deterministic'
		});
	}
	return facts;
}

export function factsFromCompanySiteText(
	text: string,
	sourceUrl: string,
	sourceType: CompanyFact['sourceType'] = 'company_site'
): CompanyFact[] {
	const cleaned = text.replace(/\s+/g, ' ').trim();
	if (cleaned.length < 40) return [];

	const sentences = cleaned
		.split(/(?<=[.!?])\s+/)
		.map((s) => s.trim())
		.filter((s) => isUsefulClaim(s) && !isBenefitsBlob(s))
		.filter((s) => COMPANY_CUE.test(s))
		.slice(0, 4);

	return sentences.map((claim) => ({
		id: cryptoRandomId(),
		claim,
		sourceType,
		sourceUrl,
		status: 'proposed' as const,
		via: 'deterministic' as const
	}));
}

export function factsFromUserNotes(notes: string): CompanyFact[] {
	const lines = notes
		.split(/\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 8 && isUsefulClaim(l.slice(0, 220)));
	return lines.slice(0, 8).map((claim) => ({
		id: cryptoRandomId(),
		claim,
		sourceType: 'user_notes' as const,
		status: 'proposed' as const,
		via: 'deterministic' as const
	}));
}
