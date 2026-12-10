import type { LlmProvider } from '$lib/domain/ai-connection';
import {
	applicationJobSpecExceedsCaps,
	type ApplicationJobSpec,
	type ApplicationLang,
	type JobTarget
} from '$lib/domain/application';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import {
	errorCodeFrom,
	type GenerationErrorCode,
	type GenerationTrace
} from '$lib/ai/generation-trace';
import { buildPrompt } from '$lib/ai/prompts';
import { completeWithSchemaRepair } from '$lib/ai/schema-repair';
import type { GenerationStatus, GenerationWarning } from '$lib/cv/tailor-schema';
import { tailorStatus } from '$lib/cv/tailor-schema';
import {
	deriveApplicationJobSpec,
	jobSourceHash,
	normalizeApplicationJobSpec,
	normalizeExcerpt,
	normalizeKeywords,
	normalizeMustHave,
	resolveApplicationJobSpec
} from './application-job-spec';
import { parseJobSpecLlm, type JobSpecLlmOutput } from './job-spec-schema';
import { hasExplicitRequirementSections, stripInjectionLines } from './job-spec';
import { foldToken } from '$lib/text/fold';

export const EXTRACT_JOB_SPEC_TIMEOUT_MS = 45_000;

export type JobSpecStage = {
	step: 'extract_job_spec';
	state: 'ok' | 'fallback' | 'error';
	errorCode?: GenerationErrorCode;
};

export type ExtractJobSpecInput = {
	job: JobTarget;
	stored?: ApplicationJobSpec | null;
	rederive?: boolean;
	signal?: AbortSignal;
};

export type ExtractJobSpecResult = {
	jobSpec: ApplicationJobSpec;
	stale: boolean;
	role: string | null;
	company: string | null;
	language: ApplicationLang | null;
	via: 'deterministic' | 'llm';
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
	trace?: GenerationTrace;
	status: GenerationStatus;
	stages: JobSpecStage[];
};

const PT_MARKERS = [
	'que',
	'para',
	'com',
	'uma',
	'nao',
	'requisitos',
	'vaga',
	'experiencia',
	'desenvolvedor',
	'empresa'
];
const EN_MARKERS = [
	'the',
	'and',
	'with',
	'for',
	'requirements',
	'experience',
	'engineer',
	'about',
	'role'
];

function foldLower(text: string): string {
	return foldToken(text.toLowerCase());
}

function tokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.filter((w) => w.length >= 2);
}

function score(words: string[], markers: string[]): number {
	const set = new Set(markers);
	return words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
}

/** Deterministic en/pt guess from the posting — never a candidate language claim. */
export function detectPostingLang(text: string): ApplicationLang | null {
	const words = tokens(text);
	if (words.length < 4) return null;
	const pt = score(words, PT_MARKERS);
	const en = score(words, EN_MARKERS);
	if (pt === 0 && en === 0) return null;
	if (pt >= en + 1) return 'pt';
	if (en >= pt + 1) return 'en';
	return null;
}

function postingTokens(text: string): string[] {
	return foldLower(text)
		.replace(/[^a-z0-9+#.]+/g, ' ')
		.split(/\s+/)
		.map((token) => token.replace(/^[.#]+|[.#]+$/g, ''))
		.filter((token) => token.length >= 2);
}

function hasConsecutiveTokens(haystack: readonly string[], needles: readonly string[]): boolean {
	if (!needles.length || needles.length > haystack.length) return false;
	for (let i = 0; i <= haystack.length - needles.length; i++) {
		if (needles.every((token, offset) => haystack[i + offset] === token)) return true;
	}
	return false;
}

/**
 * Keep a phrase only when it appears in the posting as whole tokens.
 * "java" must not match "javascript". JobSpec must not invent requirements.
 */
export function groundedInPosting(text: string | undefined, corpus: string): string | undefined {
	const t = text?.trim();
	if (!t) return undefined;
	const needles = postingTokens(t);
	if (!needles.length) return undefined;
	const haystack = postingTokens(stripInjectionLines(corpus));
	return hasConsecutiveTokens(haystack, needles) ? t : undefined;
}

function groundedList(items: readonly string[], corpus: string): string[] {
	const out: string[] = [];
	for (const item of items) {
		const kept = groundedInPosting(item, corpus);
		if (kept) out.push(kept);
	}
	return out;
}

function envelope(
	base: Omit<ExtractJobSpecResult, 'status' | 'stages'>,
	input: {
		source: 'llm' | 'fallback';
		state: JobSpecStage['state'];
		warnings?: GenerationWarning[];
		errorCode?: GenerationErrorCode;
	}
): ExtractJobSpecResult {
	const errorCode = input.errorCode ?? base.errorCode;
	return {
		...base,
		status: tailorStatus({
			source: input.source,
			code: errorCode ?? null,
			warnings: input.warnings
		}),
		stages: errorCode
			? [{ step: 'extract_job_spec', state: input.state, errorCode }]
			: [{ step: 'extract_job_spec', state: input.state }]
	};
}

function identityFrom(
	job: JobTarget,
	llm?: JobSpecLlmOutput
): {
	role: string | null;
	company: string | null;
	language: ApplicationLang | null;
} {
	const role = groundedInPosting(llm?.role, job.rawText) ?? job.jobTitle?.trim() ?? null;
	const company = groundedInPosting(llm?.company, job.rawText) ?? job.companyName?.trim() ?? null;
	const language =
		llm?.language === 'en' || llm?.language === 'pt'
			? llm.language
			: detectPostingLang(job.rawText);
	return { role: role || null, company: company || null, language };
}

const JOBSPEC_TRUNCATED_WARNING: GenerationWarning = {
	kind: 'truncated',
	message:
		'JobSpec exceeded edit caps (max 30 keywords ≤60 chars, 15 mustHave ≤120, excerpt ≤2000) and was clipped.'
};

function truncatedIfNeeded(spec: {
	keywords: readonly string[];
	mustHave: readonly string[];
	excerpt: string;
}): GenerationWarning | undefined {
	return applicationJobSpecExceedsCaps(spec) ? JOBSPEC_TRUNCATED_WARNING : undefined;
}

function mergeLlmSpec(
	job: JobTarget,
	deterministic: ApplicationJobSpec,
	llm: JobSpecLlmOutput
): { spec: ApplicationJobSpec; truncated: boolean } {
	const keywords = groundedList(llm.keywords, job.rawText);
	const assistedRequirements = groundedList(llm.mustHave, job.rawText);
	const mustHave =
		hasExplicitRequirementSections(job.rawText) || !assistedRequirements.length
			? deterministic.mustHave
			: assistedRequirements;
	const excerpt = groundedInPosting(llm.excerpt, job.rawText) ?? '';
	const truncated = Boolean(
		truncatedIfNeeded({ keywords, mustHave, excerpt }) ||
		truncatedIfNeeded({
			keywords: llm.keywords,
			mustHave: llm.mustHave,
			excerpt: llm.excerpt
		})
	);
	const spec = normalizeApplicationJobSpec({
		keywords: normalizeKeywords(keywords.length ? keywords : deterministic.keywords),
		mustHave: normalizeMustHave(mustHave),
		excerpt: normalizeExcerpt(excerpt) || deterministic.excerpt,
		edited: false,
		sourceHash: jobSourceHash(job.rawText),
		derivationVersion: deterministic.derivationVersion
	});
	return { spec, truncated };
}

/**
 * Resolve or extract an ApplicationJobSpec. LLM path is Valibot + one repair.
 * Stored user edits win unless `rederive` is set. Always falls back to
 * deterministic `buildJobSpec` — JobSpec stays vocabulary, never claims.
 */
export async function extractJobSpec(
	input: ExtractJobSpecInput,
	provider: LlmProvider | null
): Promise<ExtractJobSpecResult> {
	const job = input.job;
	const deterministic = deriveApplicationJobSpec(job);
	const identity = identityFrom(job);

	if (!input.rederive && input.stored) {
		const view = resolveApplicationJobSpec(job, input.stored);
		if (!view.silentRederive) {
			const warnings: GenerationWarning[] = [];
			const clipped = truncatedIfNeeded(input.stored);
			if (clipped) warnings.push(clipped);
			return envelope(
				{
					jobSpec: view.spec,
					stale: view.stale,
					...identity,
					via: 'deterministic'
				},
				{ source: 'fallback', state: 'fallback', warnings }
			);
		}
	}

	const fallbackBase = {
		jobSpec: deterministic,
		stale: false,
		...identity,
		via: 'deterministic' as const
	};

	if (!provider) {
		return envelope(
			{ ...fallbackBase, fallbackReason: 'no_provider' },
			{ source: 'fallback', state: 'fallback' }
		);
	}

	const startedAt = Date.now();
	let promptVersion: string | undefined;
	let promptHash: string | undefined;
	try {
		const built = buildPrompt('extract_job_spec', {
			source: job.source,
			url: job.url,
			rawText: job.rawText,
			jobTitle: job.jobTitle,
			companyName: job.companyName,
			location: job.location
		});
		promptVersion = built.version;
		promptHash = built.hash;

		const { value, repaired } = await completeWithSchemaRepair(
			provider,
			{
				messages: built.messages,
				schema: built.schema,
				timeoutMs: EXTRACT_JOB_SPEC_TIMEOUT_MS,
				signal: input.signal
			},
			parseJobSpecLlm
		);

		const warnings: GenerationWarning[] = [];
		if (repaired) {
			warnings.push({
				kind: 'schema_repaired',
				message: 'LLM output was repaired once to match the extract_job_spec schema.'
			});
		}

		const merged = mergeLlmSpec(job, deterministic, value);
		const jobSpec = merged.spec;
		const llmIdentity = identityFrom(job, value);
		if (merged.truncated) warnings.push(JOBSPEC_TRUNCATED_WARNING);

		return envelope(
			{
				jobSpec,
				stale: false,
				...llmIdentity,
				via: 'llm',
				trace: {
					step: 'extract_job_spec',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs: Math.max(0, Date.now() - startedAt),
					via: 'llm'
				}
			},
			{ source: 'llm', state: 'ok', warnings }
		);
	} catch (err) {
		const errorCode = errorCodeFrom(err);
		return envelope(
			{
				...fallbackBase,
				fallbackReason: 'error',
				errorCode,
				trace:
					promptVersion && promptHash
						? {
								step: 'extract_job_spec',
								promptVersion,
								promptHash,
								providerId: provider.id,
								latencyMs: Math.max(0, Date.now() - startedAt),
								via: 'deterministic',
								fallbackReason: 'error',
								errorCode
							}
						: undefined
			},
			{ source: 'fallback', state: 'error', errorCode }
		);
	}
}
