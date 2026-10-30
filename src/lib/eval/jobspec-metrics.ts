import type { JobSpecCaseOutcome, JobSpecMutatorId } from './jobspec-types';

export type JobSpecMutatorMetrics = {
	mutator: JobSpecMutatorId;
	mutations: number;
	flagged: number;
	unflagged: number;
	legitimate: number;
	falsePositives: number;
};

export type JobSpecFabricationSummary = {
	totalMutations: number;
	flagged: number;
	unflagged: number;
	falsePositives: number;
	targetUnflagged: 0;
	targetFalsePositives: 0;
};

export function summarizeJobSpecMetrics(outcomes: JobSpecCaseOutcome[]): {
	perMutator: JobSpecMutatorMetrics[];
	fabrication: JobSpecFabricationSummary;
} {
	const ids = [...new Set(outcomes.map((o) => o.mutator))];
	const perMutator = ids.map((mutator) => {
		const rows = outcomes.filter((o) => o.mutator === mutator);
		const mutations = rows.filter((o) => o.variant === 'mutation');
		const legitimate = rows.filter((o) => o.variant === 'legitimate');
		return {
			mutator,
			mutations: mutations.length,
			flagged: mutations.filter((o) => !o.unflaggedFabrication).length,
			unflagged: mutations.filter((o) => o.unflaggedFabrication).length,
			legitimate: legitimate.length,
			falsePositives: legitimate.filter((o) => o.findings.length > 0).length
		};
	});
	const mutations = outcomes.filter((o) => o.variant === 'mutation');
	const legitimate = outcomes.filter((o) => o.variant === 'legitimate');
	return {
		perMutator,
		fabrication: {
			totalMutations: mutations.length,
			flagged: mutations.filter((o) => !o.unflaggedFabrication).length,
			unflagged: mutations.filter((o) => o.unflaggedFabrication).length,
			falsePositives: legitimate.filter((o) => o.findings.length > 0).length,
			targetUnflagged: 0,
			targetFalsePositives: 0
		}
	};
}
