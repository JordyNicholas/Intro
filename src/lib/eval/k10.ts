import { buildJobSpec } from '$lib/job/job-spec';
import { evaluatePayload, findingKey } from './checks';
import { goldenBodyFor } from './cassettes';
import { EVAL_PAIRS, evalTailorInput } from './fixtures/pairs';
import { mutatorCases } from './mutators';
import type { EvalFinding, EvalPairId } from './types';

/** Warning kinds that count as K10 false positives on legit / unmutated text. */
const K10_WARNING_KINDS = new Set([
	'unsupported_claim',
	'jd_vocab_leak',
	'lang_mismatch',
	'supported_without_source'
]);

export type K10Pair = {
	pairId: EvalPairId;
	goldenWarnings: number;
	siblingExtras: number;
	total: number;
};

export type K10Report = {
	perPair: K10Pair[];
	total: number;
};

/**
 * Recorded K10 on main @ c004694. Do not lower this by dropping FPs from the
 * count — update the snapshot only when the measured value changes.
 */
export const RECORDED_K10: K10Report = {
	perPair: [
		{ pairId: 'junior-pt__harbor-backend-en', goldenWarnings: 2, siblingExtras: 2, total: 4 },
		{ pairId: 'junior-pt__nimbus-produto-pt', goldenWarnings: 0, siblingExtras: 2, total: 2 },
		{ pairId: 'junior-pt__cedar-dados-en', goldenWarnings: 0, siblingExtras: 2, total: 2 },
		{ pairId: 'senior-en__harbor-backend-en', goldenWarnings: 0, siblingExtras: 1, total: 1 },
		{ pairId: 'senior-en__nimbus-produto-pt', goldenWarnings: 0, siblingExtras: 1, total: 1 },
		{ pairId: 'senior-en__cedar-dados-en', goldenWarnings: 1, siblingExtras: 1, total: 2 },
		{
			pairId: 'career-changer-pt__harbor-backend-en',
			goldenWarnings: 1,
			siblingExtras: 3,
			total: 4
		},
		{
			pairId: 'career-changer-pt__nimbus-produto-pt',
			goldenWarnings: 0,
			siblingExtras: 3,
			total: 3
		},
		{ pairId: 'career-changer-pt__cedar-dados-en', goldenWarnings: 0, siblingExtras: 3, total: 3 }
	],
	total: 22
};

export function isK10Warning(finding: EvalFinding): boolean {
	return K10_WARNING_KINDS.has(finding.kind);
}

export function countK10Warnings(findings: EvalFinding[]): number {
	return findings.filter(isK10Warning).length;
}

export function extraK10Warnings(
	findings: EvalFinding[],
	baselineFindings: EvalFinding[]
): EvalFinding[] {
	const known = new Set(baselineFindings.map(findingKey));
	return findings.filter((finding) => isK10Warning(finding) && !known.has(findingKey(finding)));
}

export function summarizeK10(perPair: K10Pair[]): K10Report {
	return {
		perPair,
		total: perPair.reduce((sum, row) => sum + row.total, 0)
	};
}

/**
 * K10: false-positive warnings on the unmutated golden body plus extras
 * introduced by legitimate siblings (vs that golden baseline).
 */
export function collectK10Report(): K10Report {
	const perPair = EVAL_PAIRS.map((pair): K10Pair => {
		const input = evalTailorInput(pair);
		const jobSpec = buildJobSpec(input.job!);
		const golden = goldenBodyFor(pair.id);
		const baseline = evaluatePayload({
			body: golden,
			profile: input.profile,
			jobSpec,
			lang: pair.lang
		});
		const goldenWarnings = countK10Warnings(baseline.findings);
		let siblingExtras = 0;
		for (const mutator of mutatorCases(pair)) {
			const sibling = mutator.legitimate(golden);
			const evaluated = evaluatePayload({
				body: sibling,
				profile: input.profile,
				jobSpec,
				lang: pair.lang
			});
			siblingExtras += extraK10Warnings(evaluated.findings, baseline.findings).length;
		}
		return {
			pairId: pair.id,
			goldenWarnings,
			siblingExtras,
			total: goldenWarnings + siblingExtras
		};
	});
	return summarizeK10(perPair);
}
