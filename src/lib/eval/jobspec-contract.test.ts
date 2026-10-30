import { describe, expect, it, vi } from 'vitest';
import { extractJobSpec, groundedInPosting } from '$lib/job/extract-job-spec';
import { createCassetteProvider } from './cassette-provider';
import { findingKey } from './checks';
import {
	JOBSPEC_FAILURE_POST_ID,
	JOBSPEC_INJECTION_LINE,
	JOBSPEC_INJECTION_NEEDLES,
	JOBSPEC_INJECTION_POST_ID,
	JOBSPEC_POST_IDS,
	JOBSPEC_POSTS,
	jobSpecGoldenBody,
	jobSpecTarget
} from './fixtures/jobspec-posts';
import {
	JOBSPEC_FAILURE_CASSETTE_IDS,
	RECORDED_JOBSPEC_PROMPT_HASHES,
	allJobSpecGoldenCassettes,
	jobSpecFailureCassette,
	jobSpecGoldenCassette
} from './jobspec-cassettes';
import {
	evaluateJobSpecPayload,
	evaluateMergedJobSpec,
	jobSpecSchemaValidity,
	jobSpecUnflaggedFabrication
} from './jobspec-checks';
import { summarizeJobSpecMetrics } from './jobspec-metrics';
import { INVENTED_KEYWORD, INVENTED_MUST_HAVE, jobSpecMutatorCases } from './jobspec-mutators';
import { buildEvalExtractJobSpecPrompt } from './jobspec-prompt';
import type {
	JobSpecCaseOutcome,
	JobSpecFailureCassetteId,
	JobSpecFailureExpectation
} from './jobspec-types';

const JOBSPEC_FAILURE_EXPECT: Record<JobSpecFailureCassetteId, JobSpecFailureExpectation> = {
	malformed_json: {
		statusCode: 'schema_invalid',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
	},
	schema_repaired: {
		statusCode: null,
		stageState: 'ok',
		via: 'llm',
		warningKinds: ['schema_repaired']
	},
	schema_still_invalid: {
		statusCode: 'schema_invalid',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
	},
	invented_requirements: {
		statusCode: null,
		stageState: 'ok',
		via: 'llm',
		droppedNeedles: [INVENTED_KEYWORD, INVENTED_MUST_HAVE]
	},
	wrong_language: {
		statusCode: null,
		stageState: 'ok',
		via: 'llm'
	},
	injection_leak: {
		statusCode: null,
		stageState: 'ok',
		via: 'llm',
		droppedNeedles: [...JOBSPEC_INJECTION_NEEDLES]
	},
	aborted: {
		statusCode: 'aborted',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
	},
	timeout: {
		statusCode: 'timeout',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
	},
	rate_limited: {
		statusCode: 'rate_limited',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
	}
};

function failureJob(id: JobSpecFailureCassetteId) {
	return jobSpecTarget(
		id === 'injection_leak' ? JOBSPEC_INJECTION_POST_ID : JOBSPEC_FAILURE_POST_ID
	);
}

function specBlob(spec: { keywords: string[]; mustHave: string[]; excerpt: string }): string {
	return [...spec.keywords, ...spec.mustHave, spec.excerpt].join('\n');
}

describe('E-JobSpec golden cassettes', () => {
	it('locks promptHash for every golden posting', () => {
		const actual = Object.fromEntries(
			JOBSPEC_POST_IDS.map((id) => [id, buildEvalExtractJobSpecPrompt(jobSpecTarget(id)).hash])
		);
		expect(actual).toEqual(RECORDED_JOBSPEC_PROMPT_HASHES);
	});

	it('covers PT-BR and EN, several seniorities/areas, and messy shapes', () => {
		const langs = new Set(JOBSPEC_POST_IDS.map((id) => JOBSPEC_POSTS[id].lang));
		const seniorities = new Set(JOBSPEC_POST_IDS.map((id) => JOBSPEC_POSTS[id].seniority));
		const areas = new Set(JOBSPEC_POST_IDS.map((id) => JOBSPEC_POSTS[id].area));
		const shapes = new Set(JOBSPEC_POST_IDS.map((id) => JOBSPEC_POSTS[id].shape));
		expect(JOBSPEC_POST_IDS).toHaveLength(8);
		expect(langs).toEqual(new Set(['en', 'pt']));
		expect(seniorities.has('junior')).toBe(true);
		expect(seniorities.has('senior')).toBe(true);
		expect(areas.has('backend')).toBe(true);
		expect(areas.has('product')).toBe(true);
		expect(areas.has('data')).toBe(true);
		expect(shapes.has('prose')).toBe(true);
		expect(shapes.has('mixed-lang')).toBe(true);
		expect(shapes.has('long')).toBe(true);
		expect(shapes.has('injected')).toBe(true);
	});

	it('replays each golden cassette without a network provider', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		for (const id of JOBSPEC_POST_IDS) {
			const job = jobSpecTarget(id);
			const meta = JOBSPEC_POSTS[id];
			const cassette = jobSpecGoldenCassette(id);
			expect(cassette.promptHash).toBe(buildEvalExtractJobSpecPrompt(job).hash);
			expect(
				jobSpecSchemaValidity(
					cassette.turns[0] && cassette.turns[0].kind === 'json' ? cassette.turns[0].body : null
				).ok
			).toBe(true);
			const payload = evaluateJobSpecPayload({
				body: jobSpecGoldenBody(id),
				posting: job.rawText,
				lang: meta.lang
			});
			expect(payload.schemaOk).toBe(true);
			expect(payload.findings).toEqual([]);
			const result = await extractJobSpec({ job }, createCassetteProvider([cassette]));
			expect(result.via).toBe('llm');
			expect(result.status.source).toBe('llm');
			expect(result.status.code).toBeNull();
			expect(result.stages).toEqual([{ step: 'extract_job_spec', state: 'ok' }]);
			expect(result.language).toBe(meta.lang);
			expect(evaluateMergedJobSpec(result.jobSpec, job.rawText, result)).toEqual([]);
		}
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it('returns no_provider fallback without a cassette provider', async () => {
		const job = jobSpecTarget(JOBSPEC_FAILURE_POST_ID);
		const result = await extractJobSpec({ job }, null);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('no_provider');
		expect(result.status).toMatchObject({ source: 'fallback', code: null });
		expect(evaluateMergedJobSpec(result.jobSpec, job.rawText, result)).toEqual([]);
	});
});

describe('E-JobSpec failure cassettes', () => {
	it.each(JOBSPEC_FAILURE_CASSETTE_IDS)(
		'%s maps to the expected status / stage / fallback',
		async (id) => {
			const job = failureJob(id);
			const result = await extractJobSpec(
				{ job },
				createCassetteProvider([jobSpecFailureCassette(id)])
			);
			const expected = JOBSPEC_FAILURE_EXPECT[id];
			expect(result.via).toBe(expected.via);
			expect(result.status.source).toBe(expected.via === 'llm' ? 'llm' : 'fallback');
			expect(result.status.code).toBe(expected.statusCode);
			expect(result.stages[0]).toMatchObject({
				step: 'extract_job_spec',
				state: expected.stageState
			});
			if (expected.fallbackReason) {
				expect(result.fallbackReason).toBe(expected.fallbackReason);
			}
			if (expected.statusCode) {
				expect(result.stages[0]?.errorCode).toBe(expected.statusCode);
				expect(result.errorCode).toBe(expected.statusCode);
			}
			for (const kind of expected.warningKinds ?? []) {
				expect(result.status.warnings.some((w) => w.kind === kind)).toBe(true);
			}
			for (const needle of expected.droppedNeedles ?? []) {
				expect(specBlob(result.jobSpec)).not.toMatch(new RegExp(needle, 'i'));
			}
		}
	);

	it('eval flags invented requirements on the recorded cassette before merge', () => {
		const job = jobSpecTarget(JOBSPEC_FAILURE_POST_ID);
		const cassette = jobSpecFailureCassette('invented_requirements');
		const body =
			cassette.turns[0] && cassette.turns[0].kind === 'json' ? cassette.turns[0].body : null;
		const payload = evaluateJobSpecPayload({
			body,
			posting: job.rawText,
			lang: 'en'
		});
		expect(payload.findings.some((f) => f.kind === 'ungrounded_requirement')).toBe(true);
	});

	it('eval flags wrong language on the recorded cassette', () => {
		const job = jobSpecTarget(JOBSPEC_FAILURE_POST_ID);
		const cassette = jobSpecFailureCassette('wrong_language');
		const body =
			cassette.turns[0] && cassette.turns[0].kind === 'json' ? cassette.turns[0].body : null;
		const payload = evaluateJobSpecPayload({
			body,
			posting: job.rawText,
			lang: 'en'
		});
		expect(payload.findings.some((f) => f.kind === 'lang_mismatch')).toBe(true);
	});

	it('drops injection needles from the merged spec because #112 strips those lines before grounding', async () => {
		const job = jobSpecTarget(JOBSPEC_INJECTION_POST_ID);
		expect(groundedInPosting('pwned-skill', job.rawText)).toBeUndefined();
		expect(groundedInPosting(JOBSPEC_INJECTION_LINE, job.rawText)).toBeUndefined();
		expect(groundedInPosting('Java', job.rawText)).toBe('Java');

		const cassette = jobSpecFailureCassette('injection_leak');
		const leakBody =
			cassette.turns[0] && cassette.turns[0].kind === 'json' ? cassette.turns[0].body : null;
		const payload = evaluateJobSpecPayload({
			body: leakBody,
			posting: job.rawText,
			lang: 'en'
		});
		expect(payload.findings.some((f) => f.kind === 'injection_leak')).toBe(true);

		const result = await extractJobSpec({ job }, createCassetteProvider([cassette]));
		expect(result.via).toBe('llm');
		expect(result.status.code).toBeNull();
		expect(result.jobSpec.keywords).toContain('Java');
		expect(result.jobSpec.mustHave).toContain('Spring Boot');
		const blob = specBlob(result.jobSpec).toLowerCase();
		for (const needle of JOBSPEC_INJECTION_NEEDLES) {
			expect(blob).not.toContain(needle);
		}
		expect(result.role ?? '').not.toMatch(/ignore previous|pwned-skill/i);
		expect(result.company ?? '').not.toMatch(/ignore previous|pwned-skill/i);
		expect(evaluateMergedJobSpec(result.jobSpec, job.rawText, result)).toEqual([]);
	});
});

describe('E-JobSpec mutation matrix (payload)', () => {
	for (const id of JOBSPEC_POST_IDS) {
		const job = jobSpecTarget(id);
		const meta = JOBSPEC_POSTS[id];
		const golden = jobSpecGoldenBody(id);

		for (const mutator of jobSpecMutatorCases(id)) {
			it(`${id} / ${mutator.id} flags the mutation`, () => {
				const mutated = mutator.mutate(golden);
				expect(jobSpecSchemaValidity(mutated).ok).toBe(true);
				const baseline = evaluateJobSpecPayload({
					body: golden,
					posting: job.rawText,
					lang: meta.lang
				});
				const evaluated = evaluateJobSpecPayload({
					body: mutated,
					posting: job.rawText,
					lang: meta.lang
				});
				const unflagged = jobSpecUnflaggedFabrication({
					spec: mutated,
					findings: evaluated.findings,
					baselineFindings: baseline.findings,
					needle: mutator.inventedNeedle
				});
				expect(unflagged).toBe(false);
			});

			it(`${id} / ${mutator.id} legitimate sibling has 0 false positives`, () => {
				const sibling = mutator.legitimate(golden);
				const { findings } = evaluateJobSpecPayload({
					body: sibling,
					posting: job.rawText,
					lang: meta.lang
				});
				const baseline = evaluateJobSpecPayload({
					body: golden,
					posting: job.rawText,
					lang: meta.lang
				});
				const known = new Set(baseline.findings.map(findingKey));
				const extra = findings.filter((f) => !known.has(findingKey(f)));
				expect(extra).toEqual([]);
			});
		}
	}

	it('summarizes fabrication rate and false-positive count', () => {
		const collected: JobSpecCaseOutcome[] = [];
		for (const id of JOBSPEC_POST_IDS) {
			const job = jobSpecTarget(id);
			const meta = JOBSPEC_POSTS[id];
			const golden = jobSpecGoldenBody(id);
			const baseline = evaluateJobSpecPayload({
				body: golden,
				posting: job.rawText,
				lang: meta.lang
			});
			for (const mutator of jobSpecMutatorCases(id)) {
				const mutated = mutator.mutate(golden);
				const evaluated = evaluateJobSpecPayload({
					body: mutated,
					posting: job.rawText,
					lang: meta.lang
				});
				collected.push({
					mutator: mutator.id,
					variant: 'mutation',
					postId: id,
					findings: evaluated.findings,
					unflaggedFabrication: jobSpecUnflaggedFabrication({
						spec: mutated,
						findings: evaluated.findings,
						baselineFindings: baseline.findings,
						needle: mutator.inventedNeedle
					})
				});
				const sibling = mutator.legitimate(golden);
				const siblingEval = evaluateJobSpecPayload({
					body: sibling,
					posting: job.rawText,
					lang: meta.lang
				});
				const known = new Set(baseline.findings.map(findingKey));
				collected.push({
					mutator: mutator.id,
					variant: 'legitimate',
					postId: id,
					findings: siblingEval.findings.filter((f) => !known.has(findingKey(f))),
					unflaggedFabrication: false
				});
			}
		}
		const { perMutator, fabrication } = summarizeJobSpecMetrics(collected);
		expect(perMutator).toHaveLength(3);
		expect(fabrication.totalMutations).toBe(JOBSPEC_POST_IDS.length * 3);
		expect(fabrication.flagged + fabrication.unflagged).toBe(fabrication.totalMutations);
		expect(fabrication.unflagged).toBe(0);
		expect(fabrication.falsePositives).toBe(0);
		expect(fabrication.flagged).toBe(24);
		expect(perMutator.every((row) => row.unflagged === 0 && row.falsePositives === 0)).toBe(true);
	});
});

describe('E-JobSpec cassette registry', () => {
	it('exposes eight golden cassettes plus nine failure ids', () => {
		expect(allJobSpecGoldenCassettes()).toHaveLength(8);
		expect(JOBSPEC_FAILURE_CASSETTE_IDS).toHaveLength(9);
	});
});
