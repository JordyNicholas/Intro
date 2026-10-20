import { describe, expect, it } from 'vitest';
import { summarizeMetrics } from './metrics';
import type { CaseOutcome } from './types';

describe('summarizeMetrics', () => {
	it('counts per-mutator flags and a zero-unflagged fabrication summary', () => {
		const outcomes: CaseOutcome[] = [
			{
				mutator: 'jd_vocab_leak',
				variant: 'mutation',
				pairId: 'junior-pt__harbor-backend-en',
				findings: [{ kind: 'jd_vocab_leak', blocking: false, message: 'k8s' }],
				unflaggedFabrication: false
			},
			{
				mutator: 'jd_vocab_leak',
				variant: 'legitimate',
				pairId: 'junior-pt__harbor-backend-en',
				findings: [],
				unflaggedFabrication: false
			},
			{
				mutator: 'invented_metrics',
				variant: 'mutation',
				pairId: 'senior-en__harbor-backend-en',
				findings: [{ kind: 'unsupported_claim', blocking: false, message: '+30%' }],
				unflaggedFabrication: false
			}
		];
		const { perMutator, fabrication } = summarizeMetrics(outcomes);
		expect(perMutator.find((row) => row.mutator === 'jd_vocab_leak')).toMatchObject({
			mutations: 1,
			flagged: 1,
			unflagged: 0,
			falsePositives: 0
		});
		expect(fabrication).toEqual({
			totalMutations: 2,
			flagged: 2,
			unflagged: 0,
			targetUnflagged: 0
		});
	});
});
