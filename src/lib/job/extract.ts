import { cryptoRandomId } from '$lib/domain/profile';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyJobTarget } from '$lib/domain/application';

const TITLE_HINTS =
	/(?:job title|position|role)\s*[:\-–—]\s*(.+)/i;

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

	const companyLine = lines.find((l) => /^(company|employer)\s*[:\-]/i.test(l));
	if (companyLine) {
		companyName = companyLine.split(/[:\-–—]/).slice(1).join(':').trim();
	}

	// Common boards: first substantial line = title, second mentions company
	if (!jobTitle && lines[0] && lines[0].length < 100) {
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
	if (job.companyName) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Company name stated in the job post: ${job.companyName}`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed'
		});
	}
	if (job.jobTitle) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Role titled “${job.jobTitle}” in the job post`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed'
		});
	}
	if (job.location) {
		facts.push({
			id: cryptoRandomId(),
			claim: `Location / arrangement mentioned: ${job.location}`,
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed'
		});
	}
	// Short blurb from first paragraph
	const para = job.rawText.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p.length > 80);
	if (para) {
		facts.push({
			id: cryptoRandomId(),
			claim: para.slice(0, 280) + (para.length > 280 ? '…' : ''),
			sourceType: 'job_post',
			sourceUrl: job.url,
			status: 'proposed'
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
		.filter((s) => s.length > 40 && s.length < 240)
		.slice(0, 5);

	return sentences.map((claim) => ({
		id: cryptoRandomId(),
		claim,
		sourceType,
		sourceUrl,
		status: 'proposed' as const
	}));
}

export function factsFromUserNotes(notes: string): CompanyFact[] {
	const lines = notes
		.split(/\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 8);
	return lines.slice(0, 8).map((claim) => ({
		id: cryptoRandomId(),
		claim,
		sourceType: 'user_notes' as const,
		status: 'proposed' as const
	}));
}
