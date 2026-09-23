import type { LlmMessage } from '$lib/domain/ai-connection';
import { CORE_GUARDRAILS } from './guardrails';
import { connectionTestPrompt } from './connection_test';
import { ingestPdfPrompt } from './ingest_pdf';
import { ingestLinkedinUrlPrompt } from './ingest_linkedin_url';
import { ingestPastePrompt } from './ingest_paste';
import { normalizeProfilePrompt } from './normalize_profile';
import { extractJobPrompt } from './extract_job';
import { extractCompanyPrompt } from './extract_company';
import { briefCompanyPrompt } from './brief_company';
import { tailorCvPrompt } from './tailor_cv';
import { tailorLetterPrompt } from './tailor_letter';
import type { BuiltPrompt, PromptModule, PromptStep } from './types';

/**
 * Registry of all pipeline prompt modules.
 * Add a new step file + entry here — callers keep using buildPrompt(step, input).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Record<PromptStep, PromptModule<any>> = {
	connection_test: connectionTestPrompt,
	ingest_pdf: ingestPdfPrompt,
	ingest_linkedin_url: ingestLinkedinUrlPrompt,
	ingest_paste: ingestPastePrompt,
	normalize_profile: normalizeProfilePrompt,
	extract_job: extractJobPrompt,
	extract_company: extractCompanyPrompt,
	brief_company: briefCompanyPrompt,
	tailor_cv: tailorCvPrompt,
	tailor_letter: tailorLetterPrompt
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
	const mod = getPromptModule(step) as PromptModule<TContext>;
	const context = mod.buildContext(input);
	const systemParts = [mod.useGuardrails ? CORE_GUARDRAILS : '', mod.instructions].filter(
		Boolean
	);

	const messages: LlmMessage[] = [
		{ role: 'system', content: systemParts.join('\n\n') },
		{ role: 'user', content: JSON.stringify(context) }
	];

	return {
		step,
		messages,
		schema: mod.schema
	};
}
