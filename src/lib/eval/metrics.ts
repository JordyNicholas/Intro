import type { CaseOutcome, MutatorId } from './types';

export type MutatorMetrics = {
	mutator: MutatorId;
	mutations: number;
	flagged: number;
	unflagged: number;
	legitimate: number;
	falsePositives: number;
};

export type FabricationSummary = {
	totalMutations: number;
	flagged: number;
	unflagged: number;
	targetUnflagged: 0;
};

export function summarizeMetrics(outcomes: CaseOutcome[]): {
	perMutator: MutatorMetrics[];
	fabrication: FabricationSummary;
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
	return {
		perMutator,
		fabrication: {
			totalMutations: mutations.length,
			flagged: mutations.filter((o) => !o.unflaggedFabrication).length,
			unflagged: mutations.filter((o) => o.unflaggedFabrication).length,
			targetUnflagged: 0
		}
	};
}
