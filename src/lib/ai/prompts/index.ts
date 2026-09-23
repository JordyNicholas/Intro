/**
 * Prompt factory — one module per pipeline step, composed by buildPrompt(step, input).
 *
 * @example
 * const { messages, schema } = buildPrompt('tailor_letter', { lang, allowlist, draftParagraphs, ... });
 * await provider.completeJson({ messages, schema });
 */
export type { PromptStep, PromptModule, BuiltPrompt, JsonSchema } from './types';
export { CORE_GUARDRAILS } from './guardrails';
export { buildPrompt, getPromptModule, listPromptSteps } from './builder';

export { connectionTestPrompt, type ConnectionTestContext } from './connection_test';
export { ingestPdfPrompt, type IngestPdfContext } from './ingest_pdf';
export { ingestLinkedinUrlPrompt, type IngestLinkedinUrlContext } from './ingest_linkedin_url';
export { ingestPastePrompt, type IngestPasteContext } from './ingest_paste';
export { normalizeProfilePrompt, type NormalizeProfileContext } from './normalize_profile';
export { extractJobPrompt, type ExtractJobContext } from './extract_job';
export { extractCompanyPrompt, type ExtractCompanyContext } from './extract_company';
export { tailorCvPrompt, type TailorCvContext } from './tailor_cv';
export { tailorLetterPrompt, type TailorLetterContext } from './tailor_letter';
