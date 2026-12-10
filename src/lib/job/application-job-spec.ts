import { fnv1aHex, fnv1aHexUtf16 } from '$lib/ai/prompts/hash';
import {
	normalizeApplicationJobSpec,
	type ApplicationJobSpec,
	type JobTarget
} from '$lib/domain/application';
import { buildJobSpec, type JobSpec } from '$lib/job/job-spec';

export {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	normalizeApplicationJobSpec,
	normalizeExcerpt,
	normalizeKeywords,
	normalizeMustHave
} from '$lib/domain/application';

const DERIVATION_VERSION = 1;

export type JobSpecViewModel = {
	spec: ApplicationJobSpec;
	stale: boolean;
	silentRederive: boolean;
};

/** Persist silent re-derives and UTF-8 hash migrations; skip stale edited specs. */
export function shouldPersistResolvedJobSpec(
	view: JobSpecViewModel,
	stored?: ApplicationJobSpec | null
): boolean {
	if (view.silentRederive) return true;
	if (view.stale || !stored) return false;
	return view.spec.sourceHash !== stored.sourceHash;
}

export function jobSourceHash(rawText: string): string {
	return fnv1aHex(rawText);
}

/** True when `stored` is the current UTF-8 hash or the pre-B1 UTF-16 hash. */
export function jobSourceHashMatches(storedHash: string, rawText: string): boolean {
	return storedHash === jobSourceHash(rawText) || storedHash === fnv1aHexUtf16(rawText);
}

export function deriveApplicationJobSpec(job: JobTarget): ApplicationJobSpec {
	const derived = buildJobSpec(job);
	return normalizeApplicationJobSpec({
		keywords: derived.keywords,
		mustHave: derived.mustHave,
		excerpt: derived.excerpt,
		edited: false,
		sourceHash: jobSourceHash(job.rawText),
		derivationVersion: DERIVATION_VERSION
	});
}

export function isJobSpecStale(
	spec: ApplicationJobSpec | null | undefined,
	rawText: string
): boolean {
	if (!spec?.edited) return false;
	return !jobSourceHashMatches(spec.sourceHash, rawText);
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
	if (!jobSourceHashMatches(stored.sourceHash, job.rawText)) {
		if (stored.edited) {
			return { spec: normalizeApplicationJobSpec(stored), stale: true, silentRederive: false };
		}
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	if (!stored.edited && stored.derivationVersion !== DERIVATION_VERSION) {
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	if (stored.sourceHash !== hash) {
		if (stored.edited) {
			return {
				spec: normalizeApplicationJobSpec({ ...stored, sourceHash: hash }),
				stale: false,
				silentRederive: false
			};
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
