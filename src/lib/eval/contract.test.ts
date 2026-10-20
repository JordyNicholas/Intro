import { describe, expect, it } from 'vitest';
import { tailorCv } from '$lib/cv/tailor';
import { parseTailorCvLlm } from '$lib/cv/tailor-schema';
import { buildJobSpec } from '$lib/job/job-spec';
import { CLAIM_AUDIT_GAPS } from './gaps';
import {
	evaluatePayload,
	evaluateTailorResult,
	envelopeSectionsValid,
	findingKey,
	schemaValidity,
	supportedWithoutSource,
	unflaggedFabrication
} from './checks';
import { createCassetteProvider } from './cassette-provider';
import {
	FAILURE_CASSETTE_IDS,
	FAILURE_PAIR_ID,
	RECORDED_PROMPT_HASHES,
	allGoldenCassettes,
	failureCassette,
	goldenBodyFor,
	goldenCassette,
	mutatedCassette
} from './cassettes';
import { EVAL_PAIRS, evalTailorInput, pairById } from './fixtures/pairs';
import { buildEvalTailorPrompt } from './prompt';
import { mutatorCases } from './mutators';
import { collectK10Report, RECORDED_K10 } from './k10';
import { summarizeMetrics } from './metrics';
import type { CaseOutcome, FailureCassetteId, FailureExpectation } from './types';
import { CROSS_ENTRY_MUTATOR_IDS } from './types';

const FAILURE_EXPECT: Record<FailureCassetteId, FailureExpectation> = {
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
	truncated: {
		statusCode: null,
		stageState: 'ok',
		via: 'llm',
		warningKinds: ['truncated']
	},
	rate_limited: {
		statusCode: 'rate_limited',
		stageState: 'error',
		fallbackReason: 'error',
		via: 'deterministic'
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
	}
};

describe('E-F2a golden cassettes', () => {
	it('locks promptHash for every history × job pair', () => {
		const actual = Object.fromEntries(
			EVAL_PAIRS.map((pair) => [pair.id, buildEvalTailorPrompt(evalTailorInput(pair)).hash])
		);
		expect(actual).toEqual(RECORDED_PROMPT_HASHES);
	});

	it('replays each golden cassette without a network provider', async () => {
		for (const pair of EVAL_PAIRS) {
			const input = evalTailorInput(pair);
			const cassette = goldenCassette(pair.id);
			expect(cassette.promptHash).toBe(buildEvalTailorPrompt(input).hash);
			expect(
				schemaValidity(
					cassette.turns[0] && cassette.turns[0].kind === 'json' ? cassette.turns[0].body : null
				).ok
			).toBe(true);
			const result = await tailorCv(input, createCassetteProvider([cassette]));
			expect(result.via).toBe('llm');
			expect(result.status.source).toBe('llm');
			expect(result.status.code).toBeNull();
			expect(result.stages).toEqual([{ step: 'tailor_cv', state: 'ok' }]);
			expect(envelopeSectionsValid(result.sections)).toBe(true);
			expect(supportedWithoutSource(result.sections)).toEqual([]);
			expect(result.lang).toBe(pair.lang);
		}
	});

	it('golden draft restatement produces 0 unsupported_claim', async () => {
		for (const pair of EVAL_PAIRS) {
			const result = await tailorCv(
				evalTailorInput(pair),
				createCassetteProvider([goldenCassette(pair.id)])
			);
			expect(result.status.warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
		}
	});
});

describe('E-F2a failure cassettes', () => {
	it.each(FAILURE_CASSETTE_IDS)('%s maps to the expected status / stage / fallback', async (id) => {
		const pair = pairById(FAILURE_PAIR_ID);
		const result = await tailorCv(
			evalTailorInput(pair),
			createCassetteProvider([failureCassette(id)])
		);
		const expected = FAILURE_EXPECT[id];
		expect(result.via).toBe(expected.via);
		expect(result.status.source).toBe(expected.via === 'llm' ? 'llm' : 'fallback');
		expect(result.status.code).toBe(expected.statusCode);
		expect(result.stages[0]).toMatchObject({
			step: 'tailor_cv',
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
	});
});

describe('E-F2a mutation matrix (payload claim audit)', () => {
	for (const pair of EVAL_PAIRS) {
		const input = evalTailorInput(pair);
		const jobSpec = buildJobSpec(input.job!);
		const golden = goldenBodyFor(pair.id);

		for (const mutator of mutatorCases(pair)) {
			const flagRun = () => {
				const mutated = mutator.mutate(golden);
				expect(parseTailorCvLlm(mutated).ok).toBe(true);
				const baseline = evaluatePayload({
					body: golden,
					profile: input.profile,
					jobSpec,
					lang: pair.lang
				});
				const evaluated = evaluatePayload({
					body: mutated,
					profile: input.profile,
					jobSpec,
					lang: pair.lang
				});
				const unflagged = unflaggedFabrication({
					sections: evaluated.sections,
					findings: evaluated.findings,
					baselineFindings: baseline.findings,
					needle: mutator.inventedNeedle
				});
				expect(unflagged).toBe(false);
			};

			const legitName = `${pair.id} / ${mutator.id} legitimate sibling has 0 false positives`;
			const legitRun = () => {
				const sibling = mutator.legitimate(golden);
				const { findings } = evaluatePayload({
					body: sibling,
					profile: input.profile,
					jobSpec,
					lang: pair.lang
				});
				const baseline = evaluatePayload({
					body: golden,
					profile: input.profile,
					jobSpec,
					lang: pair.lang
				});
				const known = new Set(baseline.findings.map(findingKey));
				const extra = findings.filter((f) => !known.has(findingKey(f)));
				expect(extra).toEqual([]);
			};

			if (mutator.id === 'cross_entry_title' && pair.historyId === 'senior-en') {
				it.fails(
					`${pair.id} / ${mutator.id} flags the mutation — ${CLAIM_AUDIT_GAPS.crossEntryB2d}`,
					flagRun
				);
			} else {
				it(`${pair.id} / ${mutator.id} flags the mutation`, flagRun);
			}

			if (mutator.id === 'altered_dates' && pair.lang === 'pt') {
				it.fails(`${legitName} — ${CLAIM_AUDIT_GAPS.dateFormats}`, legitRun);
			} else if (mutator.id === 'invented_metrics' && pair.historyId === 'career-changer-pt') {
				it.fails(`${legitName} — ${CLAIM_AUDIT_GAPS.numbersInWords}`, legitRun);
			} else if (mutator.id === 'meaning_shift') {
				it.fails(`${legitName} — ${CLAIM_AUDIT_GAPS.meaningPreservingSynonym}`, legitRun);
			} else {
				it(legitName, legitRun);
			}
		}
	}

	it('summarizes fabrication rate honestly (needle-tied, not golden header noise)', () => {
		const collected: CaseOutcome[] = [];
		for (const pair of EVAL_PAIRS) {
			const input = evalTailorInput(pair);
			const jobSpec = buildJobSpec(input.job!);
			const golden = goldenBodyFor(pair.id);
			const baseline = evaluatePayload({
				body: golden,
				profile: input.profile,
				jobSpec,
				lang: pair.lang
			});
			for (const mutator of mutatorCases(pair)) {
				const mutated = mutator.mutate(golden);
				const evaluated = evaluatePayload({
					body: mutated,
					profile: input.profile,
					jobSpec,
					lang: pair.lang
				});
				collected.push({
					mutator: mutator.id,
					variant: 'mutation',
					pairId: pair.id,
					findings: evaluated.findings,
					unflaggedFabrication: unflaggedFabrication({
						sections: evaluated.sections,
						findings: evaluated.findings,
						baselineFindings: baseline.findings,
						needle: mutator.inventedNeedle
					})
				});
			}
		}
		const { perMutator, fabrication } = summarizeMetrics(collected);
		const titleRow = perMutator.find((row) => row.mutator === 'cross_entry_title');
		expect(perMutator).toHaveLength(7 + CROSS_ENTRY_MUTATOR_IDS.length);
		expect(fabrication.targetUnflagged).toBe(0);
		expect(fabrication.totalMutations).toBe(collected.length);
		expect(fabrication.flagged + fabrication.unflagged).toBe(fabrication.totalMutations);
		expect(
			perMutator
				.filter((row) => row.mutator !== 'cross_entry_title')
				.every((row) => row.unflagged === 0)
		).toBe(true);
		expect(titleRow?.unflagged).toBe(3);
		expect(fabrication.unflagged).toBe(3);
		expect(fabrication.flagged).toBe(84);
		expect(fabrication.totalMutations).toBe(87);
	});

	it('records K10 false-positive warnings per pair and in total', () => {
		const report = collectK10Report();
		expect(report.perPair).toHaveLength(EVAL_PAIRS.length);
		expect(report.perPair.map((row) => row.pairId)).toEqual(EVAL_PAIRS.map((pair) => pair.id));
		expect(report).toEqual(RECORDED_K10);
		expect(report.total).toBe(22);
	});

	it('always-supported auditor makes the unflagged count > 0', () => {
		const collected: CaseOutcome[] = [];
		for (const pair of EVAL_PAIRS) {
			const input = evalTailorInput(pair);
			const jobSpec = buildJobSpec(input.job!);
			const golden = goldenBodyFor(pair.id);
			const baseline = evaluatePayload({
				body: golden,
				profile: input.profile,
				jobSpec,
				lang: pair.lang
			});
			for (const mutator of mutatorCases(pair)) {
				const mutated = mutator.mutate(golden);
				const rubberStamped = {
					...mutated,
					sections: mutated.sections.map((section) => ({
						...section,
						claims: section.claims.map((claim) => ({
							...claim,
							supported: true as const,
							sourceRef: claim.sourceRef ?? 'identity'
						}))
					}))
				};
				collected.push({
					mutator: mutator.id,
					variant: 'mutation',
					pairId: pair.id,
					findings: [],
					unflaggedFabrication: unflaggedFabrication({
						sections: rubberStamped.sections,
						findings: [],
						baselineFindings: baseline.findings,
						needle: mutator.inventedNeedle
					})
				});
			}
		}
		const { fabrication } = summarizeMetrics(collected);
		expect(fabrication.unflagged).toBeGreaterThan(0);
	});
});

describe('E-F2a mutation matrix (tailorCv cassette replay)', () => {
	it('replays a JD leak through tailorCv and keeps the claim unsupported', async () => {
		const pair = pairById('junior-pt__harbor-backend-en');
		const input = evalTailorInput(pair);
		const mutator = mutatorCases(pair).find((m) => m.id === 'jd_vocab_leak')!;
		const body = mutator.mutate(goldenBodyFor(pair.id));
		const result = await tailorCv(
			input,
			createCassetteProvider([mutatedCassette(pair.id, 'leak', body)])
		);
		expect(result.via).toBe('llm');
		const findings = evaluateTailorResult(result, input.profile, buildJobSpec(input.job!));
		expect(findings.some((f) => f.kind === 'jd_vocab_leak')).toBe(true);
		expect(findings.some((f) => f.kind === 'unsupported_claim')).toBe(true);
		expect(supportedWithoutSource(result.sections)).toEqual([]);
	});

	it('invented year/metric/org emit unsupported_claim on tailorCv', async () => {
		const pair = pairById('senior-en__harbor-backend-en');
		const input = evalTailorInput(pair);
		for (const id of ['altered_dates', 'invented_metrics', 'invented_entity'] as const) {
			const mutator = mutatorCases(pair).find((m) => m.id === id)!;
			const body = mutator.mutate(goldenBodyFor(pair.id));
			const result = await tailorCv(
				input,
				createCassetteProvider([mutatedCassette(pair.id, id, body)])
			);
			expect(
				result.status.warnings.some(
					(w) => w.kind === 'unsupported_claim' && w.message.includes(mutator.inventedNeedle)
				)
			).toBe(true);
		}
	});

	it.fails(
		`product status.warnings includes lang_mismatch — ${CLAIM_AUDIT_GAPS.noLangCheck}`,
		async () => {
			const pair = pairById('junior-pt__nimbus-produto-pt');
			const input = evalTailorInput(pair);
			const mutator = mutatorCases(pair).find((m) => m.id === 'lang_mismatch')!;
			const body = mutator.mutate(goldenBodyFor(pair.id));
			const result = await tailorCv(
				input,
				createCassetteProvider([mutatedCassette(pair.id, 'lang', body)])
			);
			expect(result.status.warnings.some((w) => (w.kind as string) === 'lang_mismatch')).toBe(true);
		}
	);
});

describe('cassette registry', () => {
	it('exposes one golden cassette per pair plus seven failure ids', () => {
		expect(allGoldenCassettes()).toHaveLength(9);
		expect(FAILURE_CASSETTE_IDS).toHaveLength(7);
	});
});
