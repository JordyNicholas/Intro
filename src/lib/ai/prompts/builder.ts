import type { LlmMessage } from '$lib/domain/ai-connection';
import { CORE_GUARDRAILS } from './guardrails';
import { connectionTestPrompt } from './connection_test';
import { normalizeProfilePrompt } from './normalize_profile';
import { extractJobPrompt } from './extract_job';
import { extractJobSpecPrompt } from './extract_job_spec';
import { extractCompanyPrompt } from './extract_company';
import { briefCompanyPrompt } from './brief_company';
import { reviewRelevancePrompt } from './review_relevance';
import { tailorCvPrompt } from './tailor_cv';
import { tailorLetterPrompt } from './tailor_letter';
import { reviseInPlacePrompt } from './revise_in_place';
import { hashPrompt } from './hash';
import type { BuiltPrompt, PromptModule, PromptStep } from './types';

/**
 * Registry of all pipeline prompt modules.
 * Add a new step file + entry here — callers keep using buildPrompt(step, input).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Record<PromptStep, PromptModule<any>> = {
	connection_test: connectionTestPrompt,
	normalize_profile: normalizeProfilePrompt,
	extract_job: extractJobPrompt,
	extract_job_spec: extractJobSpecPrompt,
	extract_company: extractCompanyPrompt,
	brief_company: briefCompanyPrompt,
	review_relevance: reviewRelevancePrompt,
	tailor_cv: tailorCvPrompt,
	tailor_letter: tailorLetterPrompt,
	revise_in_place: reviseInPlacePrompt
};

export function getPromptModule(step: PromptStep): PromptModule {
	const mod = REGISTRY[step];
	if (!mod) {
		throw new Error(`Unknown prompt step: ${step}`);
	}
	return mod;
}

export function listPromptSteps(): PromptStep[] {
	return Object.keys(REGISTRY) as PromptStep[];
}

/**
 * Prompt factory: product preface + guardrails (when enabled) + step instructions + context.
 */
export function buildPrompt<TContext>(step: PromptStep, input: TContext): BuiltPrompt {
	return composePrompt(getPromptModule(step) as PromptModule<TContext>, input);
}

export function composePrompt<TContext>(mod: PromptModule<TContext>, input: TContext): BuiltPrompt {
	const context = mod.buildContext(input);
	const systemParts = [mod.useGuardrails ? CORE_GUARDRAILS : '', mod.instructions].filter(Boolean);

	const system = systemParts.join('\n\n');
	const user = JSON.stringify(context);

	const messages: LlmMessage[] = [
		{ role: 'system', content: system },
		{ role: 'user', content: user }
	];

	return {
		step: mod.step,
		messages,
		schema: mod.schema,
		version: mod.version,
		hash: hashPrompt(system, user)
	};
}
