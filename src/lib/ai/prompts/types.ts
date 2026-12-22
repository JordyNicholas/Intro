import type { LlmMessage } from '$lib/domain/ai-connection';

/**
 * One pipeline step → one prompt module.
 * Different user paths (PDF vs URL vs paste) share `normalize_profile` after heuristics.
 */
export type PromptStep =
	| 'normalize_profile'
	| 'extract_job'
	| 'extract_job_spec'
	| 'extract_company'
	| 'brief_company'
	| 'review_relevance'
	| 'tailor_cv'
	| 'tailor_letter'
	| 'revise_in_place'
	| 'connection_test';

export type JsonSchema = Record<string, unknown>;

export type BuiltPrompt = {
	step: PromptStep;
	messages: LlmMessage[];
	schema: JsonSchema;
	/** Author-bumped module version (string, e.g. `'1'`). */
	version: string;
	/** Hex fingerprint of normalized system+user text (see `hash.ts`). */
	hash: string;
};

/**
 * Step module contract: instructions + schema + how to slice user data into context.
 */
export type PromptModule<TContext = unknown> = {
	step: PromptStep;
	/** Author-bumped string; factory copies it onto `BuiltPrompt`. */
	version: string;
	/** Whether CORE_GUARDRAILS are prepended (false for tiny connection ping). */
	useGuardrails: boolean;
	instructions: string;
	schema: JsonSchema;
	/** Turn domain input into a JSON-serializable LLM payload. */
	buildContext: (input: TContext) => unknown;
};
