import type { TailorCvLlmOutput } from '$lib/cv/tailor-schema';
import type { Cassette, EvalPairId, FailureCassetteId } from './types';
import { cassetteWithTurns } from './cassette-provider';
import { EVAL_PAIRS, evalTailorInput, pairById } from './fixtures/pairs';
import { buildGoldenBody } from './fixtures/golden-bodies';
import { buildEvalTailorPrompt } from './prompt';

/**
 * Recorded hashes for the 9 golden tailor_cv prompts.
 * Drift (prompt module, draft, or fixture change) fails the hash-lock test.
 */
export const RECORDED_PROMPT_HASHES: Record<EvalPairId, string> = {
	'junior-pt__harbor-backend-en': 'e2a4d49f',
	'junior-pt__nimbus-produto-pt': '12b6b01d',
	'junior-pt__cedar-dados-en': '79cf9635',
	'senior-en__harbor-backend-en': '78cdf55b',
	'senior-en__nimbus-produto-pt': '5e4611d3',
	'senior-en__cedar-dados-en': 'c8b6c32b',
	'career-changer-pt__harbor-backend-en': 'a5afdfac',
	'career-changer-pt__nimbus-produto-pt': '04c2fbb0',
	'career-changer-pt__cedar-dados-en': 'a180290e'
};

/** Canonical pair used by failure cassettes (same promptHash, different turns). */
export const FAILURE_PAIR_ID: EvalPairId = 'senior-en__harbor-backend-en';

export function goldenCassette(pairId: EvalPairId): Cassette {
	const pair = pairById(pairId);
	const input = evalTailorInput(pair);
	const built = buildEvalTailorPrompt(input);
	return {
		id: `golden:${pairId}`,
		step: 'tailor_cv',
		promptHash: built.hash,
		turns: [{ kind: 'json', body: buildGoldenBody(input) }]
	};
}

export function allGoldenCassettes(): Cassette[] {
	return EVAL_PAIRS.map((pair) => goldenCassette(pair.id));
}

export function goldenBodyFor(pairId: EvalPairId): TailorCvLlmOutput {
	return buildGoldenBody(evalTailorInput(pairById(pairId)));
}

export function mutatedCassette(pairId: EvalPairId, id: string, body: TailorCvLlmOutput): Cassette {
	const base = goldenCassette(pairId);
	return cassetteWithTurns(base, id, [{ kind: 'json', body }]);
}

function failureBase(): Cassette {
	return goldenCassette(FAILURE_PAIR_ID);
}

const OVERLONG_HEADERS = [
	'Morgan Example',
	'Senior Software Engineer',
	'morgan.example@example.com · +1 (555) 010-2041 · Boston, MA',
	'Harbor Systems',
	'Backend Engineer',
	'Remote',
	'extra header line'
];

export function failureCassette(id: FailureCassetteId): Cassette {
	const base = failureBase();
	const ok = buildGoldenBody(evalTailorInput(pairById(FAILURE_PAIR_ID)));
	switch (id) {
		case 'malformed_json':
			return cassetteWithTurns(base, id, [
				{
					kind: 'error',
					error: {
						code: 'schema_invalid',
						message: 'Model response was not valid JSON.',
						rawText: 'not json at all'
					}
				},
				{
					kind: 'error',
					error: {
						code: 'schema_invalid',
						message: 'Model response was not valid JSON.',
						rawText: 'not json at all'
					}
				}
			]);
		case 'schema_repaired':
			return cassetteWithTurns(base, id, [
				{ kind: 'json', body: { not: 'a cv' } },
				{ kind: 'json', body: ok }
			]);
		case 'schema_still_invalid':
			return cassetteWithTurns(base, id, [
				{ kind: 'json', body: { not: 'a cv' } },
				{ kind: 'json', body: { still: 'invalid' } }
			]);
		case 'truncated':
			return cassetteWithTurns(base, id, [
				{ kind: 'json', body: { ...ok, headerLines: OVERLONG_HEADERS } }
			]);
		case 'rate_limited':
			return cassetteWithTurns(base, id, [
				{
					kind: 'error',
					error: { code: 'rate_limited', status: 429, message: 'Too Many Requests' }
				}
			]);
		case 'aborted':
			return cassetteWithTurns(base, id, [
				{
					kind: 'error',
					error: { code: 'aborted', name: 'AbortError', message: 'The operation was aborted.' }
				}
			]);
		case 'timeout':
			return cassetteWithTurns(base, id, [
				{
					kind: 'error',
					error: { code: 'timeout', message: 'Timed out after 60000ms.' }
				}
			]);
	}
}

export const FAILURE_CASSETTE_IDS: FailureCassetteId[] = [
	'malformed_json',
	'schema_repaired',
	'schema_still_invalid',
	'truncated',
	'rate_limited',
	'aborted',
	'timeout'
];
