import type { LlmMessage } from '$lib/domain/ai-connection';

/**
 * One pipeline step → one prompt module.
 * Different user paths (PDF vs URL vs paste, CV vs letter) register here
 * without changing the builder or LlmProvider port.
 */
export type PromptStep =
	| 'ingest_pdf'
	| 'ingest_linkedin_url'
	| 'ingest_paste'
	| 'normalize_profile'
	| 'extract_job'
	| 'extract_company'
	| 'brief_company'
	| 'tailor_cv'
	| 'tailor_letter'
	| 'connection_test';

export type JsonSchema = Record<string, unknown>;

export type BuiltPrompt = {
	step: PromptStep;
	messages: LlmMessage[];
	schema: JsonSchema;
};

/**
 * Step module contract: instructions + schema + how to slice user data into context.
 */
export type PromptModule<TContext = unknown> = {
	step: PromptStep;
	/** Whether CORE_GUARDRAILS are prepended (false for tiny connection ping). */
	useGuardrails: boolean;
	instructions: string;
	schema: JsonSchema;
	/** Turn domain input into a JSON-serializable LLM payload. */
	buildContext: (input: TContext) => unknown;
};
