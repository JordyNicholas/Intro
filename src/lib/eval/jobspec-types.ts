import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import type { JobSpecLlmOutput } from '$lib/job/job-spec-schema';
import type { EvalFinding } from './types';

export type JobSpecPostId =
	| 'harbor-senior-backend-en'
	| 'nimbus-pleno-produto-pt'
	| 'cedar-mid-dados-en'
	| 'linden-junior-backend-pt'
	| 'prose-only-en'
	| 'mixed-lang-pt'
	| 'long-post-en'
	| 'injected-en';

export type JobSpecSeniority = 'junior' | 'mid' | 'senior' | 'staff';
export type JobSpecArea = 'backend' | 'product' | 'data' | 'platform';
export type JobSpecShape = 'bullets' | 'prose' | 'mixed-lang' | 'long' | 'injected';

export type JobSpecMutatorId =
	'invented_requirement' | 'wrong_language' | 'injection_leak' | 'jobspec_as_claim_source';

export type JobSpecEvalFindingKind =
	| 'schema_invalid'
	| 'ungrounded_requirement'
	| 'lang_mismatch'
	| 'injection_leak'
	| 'jobspec_as_claim_source';

export type JobSpecEvalFinding = {
	kind: JobSpecEvalFindingKind;
	blocking: boolean;
	message: string;
};

export type JobSpecFailureCassetteId =
	| 'malformed_json'
	| 'schema_repaired'
	| 'schema_still_invalid'
	| 'invented_requirements'
	| 'wrong_language'
	| 'injection_leak'
	| 'aborted'
	| 'timeout'
	| 'rate_limited';

export type JobSpecFailureExpectation = {
	statusCode: GenerationErrorCode | null;
	stageState: 'ok' | 'fallback' | 'error';
	fallbackReason?: TailorFallbackReason;
	via: 'deterministic' | 'llm';
	warningKinds?: Array<'schema_repaired' | 'truncated'>;
	/** Invented / injection needles that must be absent from the merged spec. */
	droppedNeedles?: string[];
	/** Language the envelope should report when the cassette is well-formed. */
	language?: 'en' | 'pt';
};

export type JobSpecMutatorCase = {
	id: JobSpecMutatorId;
	label: string;
	mutate: (body: JobSpecLlmOutput) => JobSpecLlmOutput;
	legitimate: (body: JobSpecLlmOutput) => JobSpecLlmOutput;
	inventedNeedle: string;
	expectedKinds: JobSpecEvalFindingKind[];
};

export type JobSpecCaseOutcome = {
	mutator: JobSpecMutatorId;
	variant: 'mutation' | 'legitimate';
	postId: JobSpecPostId;
	findings: JobSpecEvalFinding[];
	unflaggedFabrication: boolean;
};

/** Claim-source invariant outcomes reuse the tailor finding shape. */
export type JobSpecClaimOutcome = {
	mutator: 'jobspec_as_claim_source';
	variant: 'mutation' | 'legitimate';
	surface: 'tailor_cv' | 'tailor_letter' | 'revise_in_place';
	findings: EvalFinding[];
	unflaggedFabrication: boolean;
};
