import { fnv1aHex } from '$lib/ai/prompts/hash';
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import { buildJobSpec, type JobSpec } from '$lib/job/job-spec';

/**
 * Client-edit caps from `ux/jobspec-ui`. Extract (`buildJobSpec`) stays tighter
 * (≈12 keywords / 8 mustHave / 1000 excerpt). Persist the looser caps so a
 * user-added term survives generate.
 */
export const JOBSPEC_KEYWORD_MAX = 30;
export const JOBSPEC_KEYWORD_CHARS = 60;
export const JOBSPEC_MUST_HAVE_MAX = 15;
export const JOBSPEC_MUST_HAVE_CHARS = 120;
export const JOBSPEC_EXCERPT_CHARS = 2000;

export type JobSpecViewModel = {
	spec: ApplicationJobSpec;
	stale: boolean;
	silentRederive: boolean;
};

export function jobSourceHash(rawText: string): string {
	return fnv1aHex(rawText);
}

function uniqueTrimmed(items: readonly string[], maxCount: number, maxChars: number): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of items) {
		const trimmed = item.trim().slice(0, maxChars);
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(trimmed);
		if (out.length >= maxCount) break;
	}
	return out;
}

export function normalizeKeywords(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_KEYWORD_MAX, JOBSPEC_KEYWORD_CHARS);
}

export function normalizeMustHave(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_MUST_HAVE_MAX, JOBSPEC_MUST_HAVE_CHARS);
}

export function normalizeExcerpt(value: string): string {
	return value.slice(0, JOBSPEC_EXCERPT_CHARS);
}

export function normalizeApplicationJobSpec(spec: ApplicationJobSpec): ApplicationJobSpec {
	return {
		keywords: normalizeKeywords(spec.keywords),
		mustHave: normalizeMustHave(spec.mustHave),
		excerpt: normalizeExcerpt(spec.excerpt),
		edited: spec.edited,
		sourceHash: spec.sourceHash
	};
}

export function deriveApplicationJobSpec(job: JobTarget): ApplicationJobSpec {
	const derived = buildJobSpec(job);
	return normalizeApplicationJobSpec({
		keywords: derived.keywords,
		mustHave: derived.mustHave,
		excerpt: derived.excerpt,
		edited: false,
		sourceHash: jobSourceHash(job.rawText)
	});
}

export function isJobSpecStale(
	spec: ApplicationJobSpec | null | undefined,
	rawText: string
): boolean {
	if (!spec?.edited) return false;
	return spec.sourceHash !== jobSourceHash(rawText);
}

/**
 * Resolve the spec the desk / generate should use.
 * Unedited + hash drift → silent re-derive. Edited + hash drift → keep + stale.
 */
export function resolveApplicationJobSpec(
	job: JobTarget,
	stored?: ApplicationJobSpec | null
): JobSpecViewModel {
	const hash = jobSourceHash(job.rawText);
	if (!stored) {
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	if (stored.sourceHash !== hash) {
		if (stored.edited) {
			return { spec: normalizeApplicationJobSpec(stored), stale: true, silentRederive: false };
		}
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	return { spec: normalizeApplicationJobSpec(stored), stale: false, silentRederive: false };
}

export function toPromptJobSpec(spec: Pick<JobSpec, 'keywords' | 'mustHave' | 'excerpt'>): JobSpec {
	return {
		keywords: spec.keywords,
		mustHave: spec.mustHave,
		excerpt: spec.excerpt
	};
}

export function isApplicationJobSpec(value: unknown): value is ApplicationJobSpec {
	if (!value || typeof value !== 'object') return false;
	const rec = value as { edited?: unknown; sourceHash?: unknown };
	return typeof rec.edited === 'boolean' && typeof rec.sourceHash === 'string';
}

/**
 * Job vocabulary for tailor / revise / emphasis.
 * A stored ApplicationJobSpec wins when it is still current or user-edited.
 * A bare prompt JobSpec is used as-is. Otherwise derive from the posting.
 */
export function resolvePromptJobSpec(
	job: JobTarget,
	stored?: ApplicationJobSpec | JobSpec | null
): JobSpec {
	if (!stored) return buildJobSpec(job);
	if (isApplicationJobSpec(stored)) {
		return toPromptJobSpec(resolveApplicationJobSpec(job, stored).spec);
	}
	return toPromptJobSpec(stored);
}
