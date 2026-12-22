/**
 * Prompt factory — one module per pipeline step, composed by buildPrompt(step, input).
 *
 * Pipeline story: normalize profile → extract job & company → brief company → tailor CV/letter.
 *
 * @example
 * const { messages, schema } = buildPrompt('tailor_letter', { lang, allowlist, companyBriefing, ... });
 * await provider.completeJson({ messages, schema });
 */
export type { PromptStep, PromptModule, BuiltPrompt, JsonSchema } from './types';
export { CORE_GUARDRAILS, PRODUCT_PREFACE } from './guardrails';
export { buildPrompt, getPromptModule, listPromptSteps } from './builder';

export { connectionTestPrompt, type ConnectionTestContext } from './connection_test';
export { normalizeProfilePrompt, type NormalizeProfileContext } from './normalize_profile';
export { extractJobPrompt, type ExtractJobContext } from './extract_job';
export { extractJobSpecPrompt, type ExtractJobSpecContext } from './extract_job_spec';
export { extractCompanyPrompt, type ExtractCompanyContext } from './extract_company';
export { reviewRelevancePrompt, type RelevanceReviewContext } from './review_relevance';
export { briefCompanyPrompt, type BriefCompanyContext } from './brief_company';
export { tailorCvPrompt, type TailorCvContext } from './tailor_cv';
export { tailorLetterPrompt, type TailorLetterContext } from './tailor_letter';
export { reviseInPlacePrompt, type ReviseInPlaceContext } from './revise_in_place';
