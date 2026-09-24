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
	if (
		/this website need(?:s)? javascript|enable javascript|javascript is required|please enable javascript|noscript/i.test(
			t
		)
	) {
		return true;
	}
	return t.length < 80 && /javascript/i.test(t);
}

/** Fill a missing title or company from the job URL. Does not overwrite a real extract. */
export function jobWithUrlHints(job: JobTarget): JobTarget {
	const jobTitle = job.jobTitle?.trim() || titleFromJobUrl(job.url);
	const companyName = job.companyName?.trim() || companyFromJobUrl(job.url);
	if (jobTitle === job.jobTitle && companyName === job.companyName) return job;
	return {
		...job,
		jobTitle: jobTitle || undefined,
		companyName: companyName || undefined
	};
}

/** Repair a stored application whose board URL never yielded a title. */
export function applicationWithJobHints(app: Application): Application {
	const job = jobWithUrlHints(app.job);
	if (job === app.job) return app;
	const rebuilt = [job.companyName, job.jobTitle].filter(Boolean).join(' · ');
	const label = app.label === 'Untitled application' && rebuilt ? rebuilt : app.label;
	return { ...app, job, label, updatedAt: new Date().toISOString() };
}
