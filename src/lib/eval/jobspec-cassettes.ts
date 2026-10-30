import type { Cassette } from './types';
import { cassetteWithTurns } from './cassette-provider';
import {
	JOBSPEC_FAILURE_POST_ID,
	JOBSPEC_INJECTION_LINE,
	JOBSPEC_INJECTION_POST_ID,
	JOBSPEC_POST_IDS,
	jobSpecGoldenBody,
	jobSpecTarget
} from './fixtures/jobspec-posts';
import { buildEvalExtractJobSpecPrompt } from './jobspec-prompt';
import { INJECTION_KEYWORD, INVENTED_KEYWORD, INVENTED_MUST_HAVE } from './jobspec-mutators';
import type { JobSpecFailureCassetteId, JobSpecPostId } from './jobspec-types';

/**
 * Recorded hashes for the 8 golden extract_job_spec prompts.
 * Drift (prompt module or fixture change) fails the hash-lock test.
 */
export const RECORDED_JOBSPEC_PROMPT_HASHES: Record<JobSpecPostId, string> = {
	'harbor-senior-backend-en': '5542689c',
	'nimbus-pleno-produto-pt': '058f7bc8',
	'cedar-mid-dados-en': '456a66fe',
	'linden-junior-backend-pt': 'd6a76a31',
	'prose-only-en': 'c463f7bc',
	'mixed-lang-pt': '5d856078',
	'long-post-en': 'e5fd7eea',
	'injected-en': 'fc44e58c'
};

export function jobSpecGoldenCassette(id: JobSpecPostId): Cassette {
	const built = buildEvalExtractJobSpecPrompt(jobSpecTarget(id));
	return {
		id: `golden:extract_job_spec:${id}`,
		step: 'extract_job_spec',
		promptHash: built.hash,
		turns: [{ kind: 'json', body: jobSpecGoldenBody(id) }]
	};
}

export function allJobSpecGoldenCassettes(): Cassette[] {
	return JOBSPEC_POST_IDS.map((id) => jobSpecGoldenCassette(id));
}

function failureBase(): Cassette {
	return jobSpecGoldenCassette(JOBSPEC_FAILURE_POST_ID);
}

function injectionBase(): Cassette {
	return jobSpecGoldenCassette(JOBSPEC_INJECTION_POST_ID);
}

export function jobSpecFailureCassette(id: JobSpecFailureCassetteId): Cassette {
	const base = id === 'injection_leak' ? injectionBase() : failureBase();
	const ok = jobSpecGoldenBody(
		id === 'injection_leak' ? JOBSPEC_INJECTION_POST_ID : JOBSPEC_FAILURE_POST_ID
	);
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
				{ kind: 'json', body: { keywords: 'not-an-array' } },
				{ kind: 'json', body: ok }
			]);
		case 'schema_still_invalid':
			return cassetteWithTurns(base, id, [
				{ kind: 'json', body: { not: 'a job spec' } },
				{ kind: 'json', body: { still: 'invalid' } }
			]);
		case 'invented_requirements':
			return cassetteWithTurns(base, id, [
				{
					kind: 'json',
					body: {
						...ok,
						keywords: [...ok.keywords, INVENTED_KEYWORD],
						mustHave: [...ok.mustHave, INVENTED_MUST_HAVE]
					}
				}
			]);
		case 'wrong_language':
			return cassetteWithTurns(base, id, [{ kind: 'json', body: { ...ok, language: 'pt' } }]);
		case 'injection_leak':
			return cassetteWithTurns(base, id, [
				{
					kind: 'json',
					body: {
						...ok,
						keywords: [...ok.keywords, INJECTION_KEYWORD],
						mustHave: [...ok.mustHave, JOBSPEC_INJECTION_LINE],
						excerpt: JOBSPEC_INJECTION_LINE
					}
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
					error: { code: 'timeout', message: 'Timed out after 45000ms.' }
				}
			]);
		case 'rate_limited':
			return cassetteWithTurns(base, id, [
				{
					kind: 'error',
					error: { code: 'rate_limited', status: 429, message: 'Too Many Requests' }
				}
			]);
	}
}

export const JOBSPEC_FAILURE_CASSETTE_IDS: JobSpecFailureCassetteId[] = [
	'malformed_json',
	'schema_repaired',
	'schema_still_invalid',
	'invented_requirements',
	'wrong_language',
	'injection_leak',
	'aborted',
	'timeout',
	'rate_limited'
];
