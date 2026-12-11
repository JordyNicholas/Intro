import type { Application, JobTarget } from '$lib/domain/application';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Path segments that are board chrome, not a job title. */
const SLUG_SKIP = new Set([
	'vagas',
	'vaga',
	'jobs',
	'job',
	'careers',
	'career',
	'tecnologia',
	'tech',
	'about',
	'company'
]);

const SMALL_WORDS = new Set([
	'em',
	'de',
	'da',
	'do',
	'das',
	'dos',
	'para',
	'e',
	'a',
	'o',
	'or',
	'and',
	'of',
	'the',
	'for',
	'to',
	'in'
]);

/**
 * Last hyphenated path segment of a job URL, as a readable title.
 * InHire shells hide the posting in JavaScript; the slug still names the role.
 */
export function titleFromJobUrl(url: string | undefined): string | undefined {
	if (!url) return undefined;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return undefined;
	}
	const segments = parsed.pathname
		.split('/')
		.map((s) => {
			try {
				return decodeURIComponent(s);
			} catch {
				return s;
			}
		})
		.filter(Boolean);

	for (let i = segments.length - 1; i >= 0; i--) {
		const seg = segments[i]!.replace(/\.html?$/i, '');
		if (UUID_RE.test(seg)) continue;
		if (SLUG_SKIP.has(seg.toLowerCase())) continue;
		if (!seg.includes('-') || seg.length < 12) continue;
		const words = seg.split('-').filter(Boolean);
		if (words.length < 3) continue;
		return words
			.map((word, index) => {
				const lower = word.toLowerCase();
				if (index > 0 && SMALL_WORDS.has(lower)) return lower;
				return lower.charAt(0).toUpperCase() + lower.slice(1);
			})
			.join(' ');
	}
	return undefined;
}

/** Company label from a job-board host when the page itself is an empty shell. */
export function companyFromJobUrl(url: string | undefined): string | undefined {
	if (!url) return undefined;
	try {
		const host = new URL(url).hostname.toLowerCase();
		const inhire = host.match(/^([a-z0-9-]+)\.inhire\.app$/);
		const sub = inhire?.[1];
		if (!sub || sub === 'www') return undefined;
		const name = sub.replace(/-/g, ' ');
		return name.charAt(0).toUpperCase() + name.slice(1);
	} catch {
		return undefined;
	}
}

export function looksLikeJsShell(text: string): boolean {
	const t = text.replace(/\s+/g, ' ').trim();
	if (!t) return false;
	return /\b(?:(?:this (?:website|site|app|page) (?:needs?|requires?)|(?:please\s+)?enable) javascript\b|javascript is required (?:to (?:view|load|access|run|use)|for (?:this|the) (?:site|website|page|app))\b|you need to enable javascript\b)|^noscript$/i.test(
		t
	);
}

function looksLikePlace(value: string): boolean {
	const text = value.trim();
	if (text.length < 3 || text.length > 80) return false;
	return (
		/(remote|hybrid|onsite|são paulo|sao paulo|london|new york|brazil|brasil)/i.test(text) ||
		/,/.test(text)
	);
}

/**
 * A LinkedIn document title stores `LINA — São Paulo, São Paulo, Brazil` as the company.
 * Keep the name and put the place in location.
 */
export function repairGluedCompany(job: JobTarget): JobTarget {
	const company = job.companyName?.trim();
	if (!company) return job;
	const parts = company.split(/\s+[—–]\s+/);
	if (parts.length < 2) return job;
	const name = parts[0]?.trim() ?? '';
	const place = parts
		.slice(1)
		.join(' — ')
		.replace(/\s*\|\s*LinkedIn.*$/i, '')
		.trim();
	if (!name || name.length > 48 || !looksLikePlace(place)) return job;
	if (name === job.companyName && (job.location?.trim() || '') === place) return job;
	return {
		...job,
		companyName: name,
		location: job.location?.trim() || place
	};
}

/** Fill a missing title or company from the job URL. Does not overwrite a real extract. */
export function jobWithUrlHints(job: JobTarget): JobTarget {
	const hinted: JobTarget = {
		...job,
		jobTitle: job.jobTitle?.trim() || titleFromJobUrl(job.url) || undefined,
		companyName: job.companyName?.trim() || companyFromJobUrl(job.url) || undefined
	};
	const repaired = repairGluedCompany(hinted);
	if (
		repaired.jobTitle === job.jobTitle &&
		repaired.companyName === job.companyName &&
		repaired.location === job.location
	) {
		return job;
	}
	return repaired;
}

/** Repair a stored application whose board URL never yielded a title. */
export function applicationWithJobHints(app: Application): Application {
	const job = jobWithUrlHints(app.job);
	if (job === app.job) return app;
	const previous = [app.job.companyName, app.job.jobTitle].filter(Boolean).join(' · ');
	const rebuilt = [job.companyName, job.jobTitle].filter(Boolean).join(' · ');
	const label =
		(app.label === previous || app.label === 'Untitled application') && rebuilt
			? rebuilt
			: app.label;
	return { ...app, job, label, updatedAt: new Date().toISOString() };
}
