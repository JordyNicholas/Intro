import { cryptoRandomId } from '$lib/domain/profile';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyJobTarget } from '$lib/domain/application';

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
	'etc'
]);

/** UI / chrome phrases that should never become company facts. */
const JUNK_FACT =
	/\b(this button|click here|cookie|sign in|log in|javascript|accessibility|aria-|menu item|dropdown|search type|currently selected|subscribe|newsletter|privacy policy|terms of (use|service)|accept all|reject all|enable cookies|screen reader)\b/i;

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

function isUsefulClaim(text: string): boolean {
	const t = text.trim();
	if (t.length < 24 || t.length > 220) return false;
	if (JUNK_FACT.test(t)) return false;
	if (/^https?:\/\//i.test(t)) return false;
	if ((t.match(/\|/g) ?? []).length >= 3) return false;
	// Prefer sentences that look like statements about the company / role.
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

	// Common boards: first substantial line = title, second mentions company
	if (!jobTitle && lines[0] && lines[0].length < 100 && !JUNK_FACT.test(lines[0])) {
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
		keywords: extractKeywords(text)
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
		.find(
			(p) =>
				isUsefulClaim(p.slice(0, 220)) && /(we|our|company|mission|product|team|building)/i.test(p)
		);
	if (para) {
		facts.push({
			id: cryptoRandomId(),
			claim: para.slice(0, 200) + (para.length > 200 ? '…' : ''),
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
		.filter(isUsefulClaim)
		.filter((s) => /(we|our|company|mission|product|customers|founded|team|building)/i.test(s))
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
