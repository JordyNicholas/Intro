import type { CompanyFact, JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';

function clean(s: string | undefined): string {
	return (s ?? '').trim();
}

/**
 * Strings the LLM may reuse — shared by letter + CV tailor paths.
 * Never invent beyond this list.
 */
export function allowlistFromProfileJobFacts(input: {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
}): string[] {
	const { profile, job, approvedFacts } = input;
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
	if (job.companyName) items.push(job.companyName);
	if (job.jobTitle) items.push(job.jobTitle);
	if (job.location) items.push(job.location);
	items.push(...(job.keywords ?? []));
	for (const f of approvedFacts) items.push(f.claim);
	return items.map(clean).filter(Boolean);
}

function significantTokens(text: string): string[] {
	return text
		.toLowerCase()
		.split(/[^a-z0-9+#.]+/i)
		.filter((t) => t.length >= 4);
}

/**
 * Prefer phrase hits from the allowlist. For longer text, require enough
 * significant tokens to also appear in allowlist phrases (not a single name drop).
 */
export function textLooksGrounded(text: string, allowlist: string[]): boolean {
	if (!allowlist.length) return true;
	const lower = text.toLowerCase();
	const phraseHits = allowlist.filter((a) => a.length >= 4 && lower.includes(a.toLowerCase()));
	if (phraseHits.length === 0) {
		return text.length < 80 && !/\d{4}/.test(text);
	}
	// Short reuse of known phrases is fine; longer prose needs denser overlap.
	if (text.length < 100) return true;

	const allowBlob = allowlist.join(' ').toLowerCase();
	const tokens = significantTokens(text);
	if (tokens.length === 0) return phraseHits.length > 0;
	const grounded = tokens.filter((t) => allowBlob.includes(t));
	return grounded.length / tokens.length >= 0.35 || phraseHits.length >= 2;
}
