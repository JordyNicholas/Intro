import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { buildFitMap } from '$lib/fit/fit-map';
import { anchorPostingRequirements, retrievalEvidence } from '$lib/retrieval/contracts';
import { platformCase } from './ai-engineering-fixtures';
import { releaseCases } from './fixtures';

const LIMIT = 3;
type Query = {
	id: string;
	quote: string;
	gold: readonly string[];
	priority: 'required' | 'preferred';
	/** Strongest label from the fixture; ranking cannot change it. */
	support: 'covered' | 'partial' | 'gap';
	lexicalTerm?: string;
	prohibited?: readonly string[];
};
type BenchmarkCase = {
	id: string;
	lang: 'en' | 'pt';
	profile: Profile;
	posting: string;
	queries: Query[];
};

const [transit, operations] = releaseCases;
const operationsQuery = 'Reduce repeated support work by improving how tickets are triaged.';
const cases: BenchmarkCase[] = [
	{
		id: transit!.id,
		lang: 'en',
		profile: transit!.profile,
		posting: transit!.job.rawText,
		queries: [
			{
				id: 'sql',
				quote: 'SQL',
				gold: ['experience[0].bullets[0]'],
				priority: 'required',
				support: 'covered'
			},
			{ id: 'snowflake', quote: 'Snowflake', gold: [], priority: 'required', support: 'gap' },
			{
				id: 'metabase',
				quote: 'Metabase',
				gold: ['experience[0].bullets[1]'],
				priority: 'preferred',
				support: 'covered'
			}
		]
	},
	{
		id: operations!.id,
		lang: 'pt',
		profile: operations!.profile,
		posting: operations!.job.rawText + '\n' + operationsQuery,
		queries: [
			{
				id: 'tableau',
				quote: 'Tableau',
				gold: ['experience[1].bullets[0]'],
				priority: 'required',
				support: 'covered'
			},
			{ id: 'sap', quote: 'SAP', gold: [], priority: 'required', support: 'gap' },
			{
				id: 'triage',
				quote: operationsQuery,
				gold: ['experience[2].bullets[0]'],
				priority: 'required',
				support: 'covered'
			}
		]
	},
	{
		id: platformCase.id,
		lang: 'en',
		profile: emptyProfile({
			id: 'eval-platform',
			experience: platformCase.roles.map(({ id, employer, title, achievement }) => ({
				id,
				company: employer,
				title,
				bullets: [achievement]
			})),
			skills: ['GitHub Actions']
		}),
		posting: platformCase.posting.lines.join('\n'),
		queries: [
			{
				id: 'production',
				quote: 'Own production deployment pipelines.',
				gold: ['experience[0].bullets[0]'],
				priority: 'required',
				support: 'partial'
			},
			{
				id: 'kubernetes',
				quote: 'Maintain Kubernetes clusters.',
				gold: [],
				priority: 'required',
				support: 'gap',
				prohibited: ['experience[0].bullets[0]']
			},
			{
				id: 'github-actions',
				quote: 'GitHub Actions is preferred.',
				lexicalTerm: 'GitHub Actions',
				gold: ['skills[0]'],
				priority: 'preferred',
				support: 'covered'
			}
		]
	}
];

type RankResult = {
	loadMs: number;
	cases: Record<
		string,
		{
			ranks: Record<string, number[]>;
			indexMs: number;
			queryP50Ms: number;
			queryP95Ms: number;
		}
	>;
};

async function createInputs() {
	return Promise.all(
		cases.map(async (entry) => {
			const evidence = await retrievalEvidence(entry.profile);
			const anchors = await anchorPostingRequirements(
				{ id: entry.id, text: entry.posting },
				entry.queries.map(({ quote, priority }) => {
					const start = entry.posting.indexOf(quote);
					return { quote, priority, start, end: start + quote.length };
				})
			);
			expect(anchors.rejected).toEqual([]);
			const queries = entry.queries.map((query, index) => {
				const anchor = anchors.requirements[index]!;
				expect(anchor.quote).toBe(query.quote);
				for (const path of query.gold)
					expect(evidence.some(({ source }) => source.ref.path === path)).toBe(true);
				const term = query.lexicalTerm ?? anchor.quote;
				const match = buildFitMap({
					lang: entry.lang,
					profile: entry.profile,
					spec: { mustHave: [term], keywords: [] }
				});
				const item = match.ok ? match.map.items[0] : undefined;
				const direct =
					item?.status === 'evidenced'
						? item.evidence.flatMap(({ ref }) => {
								const span = evidence.findIndex(({ source }) => source.ref.path === ref.path);
								return span === -1 ? [] : [span];
							})
						: [];
				return { ...query, direct };
			});
			return { id: entry.id, evidence, queries };
		})
	);
}

function summarize(
	indices: number[],
	entry: Awaited<ReturnType<typeof createInputs>>[number],
	query: Query
) {
	const paths = indices.map((index) => entry.evidence[index]!.source.ref.path);
	return {
		paths,
		hits: query.gold.filter((path) => paths.includes(path)).length,
		nearMisses: (query.prohibited ?? []).filter((path) => paths.includes(path)).length,
		contextBytes: new TextEncoder().encode(
			JSON.stringify(indices.map((index) => entry.evidence[index]!.text))
		).length
	};
}

it('validates the fixed-budget source and lexical baselines without a model', async () => {
	const entries = await createInputs();
	for (const entry of entries)
		for (const query of entry.queries) {
			expect(query.direct.length).toBeLessThanOrEqual(LIMIT);
			if (query.support === 'gap') expect(query.direct).toEqual([]);
		}
	expect(entries[0]?.queries[0]?.direct.length).toBeGreaterThan(0);
	expect(entries[1]?.queries.find(({ id }) => id === 'triage')?.direct).toEqual([]);
});

const model = process.env.INTRO_E5_MODEL_DIR;
const python = process.env.INTRO_E5_PYTHON;

it.skipIf(!model && !python)(
	'compares lexical and local E5 candidates without promoting them to coverage',
	async () => {
		if (!model || !python) throw new Error('Set both INTRO_E5_MODEL_DIR and INTRO_E5_PYTHON.');
		const entries = await createInputs();
		const worker = fileURLToPath(new URL('../../../../scripts/eval-e5-local.py', import.meta.url));
		const payload = entries.map(({ id, evidence, queries }) => ({
			id,
			passages: evidence.map(({ text }) => text),
			queries: queries.map(({ id: queryId, quote }) => ({ id: queryId, text: quote }))
		}));
		const result = spawnSync(python, [worker, model], {
			input: JSON.stringify(payload),
			encoding: 'utf8',
			timeout: 30_000
		});
		expect(result.error).toBeUndefined();
		expect(result.status, result.stderr).toBe(0);
		const report = JSON.parse(result.stdout) as RankResult;
		process.stdout.write(
			JSON.stringify({ eval: 'local-e5-v1', modelLoadMs: report.loadMs }) + '\n'
		);
		for (const entry of entries) {
			const run = report.cases[entry.id]!;
			const { ranks, ...timings } = run;
			process.stdout.write(
				JSON.stringify({ eval: 'local-e5-v1', fixture: entry.id, ...timings }) + '\n'
			);
			for (const query of entry.queries) {
				const ordered = ranks[query.id]!;
				expect([...ordered].sort((a, b) => a - b)).toEqual(entry.evidence.map((_, index) => index));
				const hybrid = [...new Set([...query.direct, ...ordered])].slice(0, LIMIT);
				expect(hybrid.slice(0, query.direct.length)).toEqual(query.direct);
				process.stdout.write(
					JSON.stringify({
						fixture: entry.id,
						query: query.id,
						supportLabel: query.support,
						labeled: query.gold.length,
						prefix: summarize(
							entry.evidence.slice(0, LIMIT).map((_, index) => index),
							entry,
							query
						),
						lexical: summarize(query.direct, entry, query),
						hybrid: summarize(hybrid, entry, query)
					}) + '\n'
				);
			}
		}
	},
	40_000
);
