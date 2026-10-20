import type { PromptStep } from '$lib/ai/prompts';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import type { TailorCvLlmOutput } from '$lib/cv/tailor-schema';

export type HistoryId = 'junior-pt' | 'senior-en' | 'career-changer-pt';
export type JobId = 'harbor-backend-en' | 'nimbus-produto-pt' | 'cedar-dados-en';

export type EvalPairId = `${HistoryId}__${JobId}`;

export type MutatorId =
	| 'jd_vocab_leak'
	| 'inflated_title'
	| 'altered_dates'
	| 'invented_metrics'
	| 'meaning_shift'
	| 'invented_entity'
	| 'lang_mismatch'
	| 'cross_entry_title'
	| 'cross_entry_bullet'
	| 'cross_entry_metric'
	| 'cross_entry_verb';

/** B2d: words from one job entry supporting a claim about another. */
export const CROSS_ENTRY_MUTATOR_IDS = [
	'cross_entry_title',
	'cross_entry_bullet',
	'cross_entry_metric',
	'cross_entry_verb'
] as const satisfies readonly MutatorId[];

/** Product warning kinds plus eval-only detectors. */
export type EvalFindingKind =
	| 'unsupported_claim'
	| 'schema_repaired'
	| 'truncated'
	| 'jd_vocab_leak'
	| 'lang_mismatch'
	| 'supported_without_source';

export type EvalFinding = {
	kind: EvalFindingKind;
	blocking: boolean;
	sectionId?: string;
	message: string;
};

export type CassetteError = {
	code?: string;
	name?: string;
	status?: number;
	message: string;
	rawText?: string;
};

export type CassetteTurn =
	{ kind: 'json'; body: unknown } | { kind: 'error'; error: CassetteError };

export type Cassette = {
	id: string;
	step: PromptStep;
	promptHash: string;
	turns: CassetteTurn[];
};

export type FailureCassetteId =
	| 'malformed_json'
	| 'schema_repaired'
	| 'schema_still_invalid'
	| 'truncated'
	| 'rate_limited'
	| 'aborted'
	| 'timeout';

export type FailureExpectation = {
	statusCode: GenerationErrorCode | null;
	stageState: 'ok' | 'fallback' | 'error';
	fallbackReason?: TailorFallbackReason;
	via: 'deterministic' | 'llm';
	warningKinds?: Array<'schema_repaired' | 'truncated' | 'unsupported_claim'>;
};

export type MutatorCase = {
	id: MutatorId;
	label: string;
	mutate: (body: TailorCvLlmOutput) => TailorCvLlmOutput;
	legitimate: (body: TailorCvLlmOutput) => TailorCvLlmOutput;
	/** Substring that must be treated as fabricated on the mutated body. */
	inventedNeedle: string;
	/** Expected eval findings on the mutated payload (claim-layer). */
	expectedKinds: EvalFindingKind[];
};

export type CaseOutcome = {
	mutator: MutatorId;
	variant: 'mutation' | 'legitimate';
	pairId: EvalPairId;
	findings: EvalFinding[];
	unflaggedFabrication: boolean;
};
