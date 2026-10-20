import { describe, expect, it } from 'vitest';
import { countK10Warnings, extraK10Warnings, summarizeK10, type K10Pair } from './k10';

describe('K10 false-positive warnings', () => {
	it('counts warning kinds only', () => {
		expect(
			countK10Warnings([
				{ kind: 'unsupported_claim', blocking: false, message: 'date' },
				{ kind: 'schema_repaired', blocking: false, message: 'repaired' }
			])
		).toBe(1);
	});

	it('treats sibling extras against the golden baseline', () => {
		const baseline = [{ kind: 'unsupported_claim' as const, blocking: false, message: 'header' }];
		const extras = extraK10Warnings(
			[
				{ kind: 'unsupported_claim', blocking: false, message: 'header' },
				{ kind: 'unsupported_claim', blocking: false, message: 'quinze por cento' }
			],
			baseline
		);
		expect(extras).toHaveLength(1);
		expect(extras[0]?.message).toBe('quinze por cento');
	});

	it('sums per-pair golden warnings and sibling extras', () => {
		const perPair: K10Pair[] = [
			{
				pairId: 'junior-pt__harbor-backend-en',
				goldenWarnings: 0,
				siblingExtras: 2,
				total: 2
			},
			{
				pairId: 'senior-en__harbor-backend-en',
				goldenWarnings: 0,
				siblingExtras: 1,
				total: 1
			}
		];
		expect(summarizeK10(perPair)).toEqual({ perPair, total: 3 });
	});
});
