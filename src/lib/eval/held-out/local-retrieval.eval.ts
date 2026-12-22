import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { buildFitMap } from '$lib/fit/fit-map';
import { anchorPostingRequirements, retrievalEvidence } from '$lib/retrieval/contracts';
import { platformCase } from './ai-engineering-fixtures';
import { releaseCases } from './fixtures';

const LIMIT = 3;
const CONTEXT_BYTES = 3072;
const encoder = new TextEncoder();
type Query = {
	id: string;
	quote: string;
	gold: readonly string[];
	priority: 'required' | 'preferred';
	/** Strongest label from the fixture; ranking cannot change it. */
	support: 'covered' | 'partial' | 'gap';
	lexicalTerm?: string;
	prohibited?: readonly string[];
	/** Attribution foil, excluded from aggregate quality rates. */
	ownerFoil?: boolean;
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

// Fresh held-out cases. Labels are tied to exact fields; their stable evidence
// IDs and revisions are resolved before any ranker sees the query.
const runbook = 'Organizei os guias operacionais em um índice pesquisável.';
const pt = emptyProfile({
	id: 'eval-runbooks-pt',
	experience: [
		{
			id: 'runbook-owner',
			company: 'Example Studio',
			title: 'Analista',
			bullets: [runbook, 'Liderou a atualização do banco PostgreSQL no Amazon Aurora.']
		},
		{
			id: 'runbook-decoy',
			company: 'Example Studio',
			title: 'Assistente',
			bullets: ['Escrevi um guia operacional para uma equipe.']
		}
	]
});
const runbookQuote = 'Improve runbook discoverability.';
const sqlQuote = 'Bancos SQL e NoSQL';
cases.push({
	id: 'held-out-runbooks-pt-en',
	lang: 'pt',
	profile: pt,
	posting: [runbookQuote, sqlQuote].join('\n'),
	queries: [
		{
			id: 'semantic-miss',
			quote: runbookQuote,
			gold: ['experience[0].bullets[0]'],
			prohibited: ['experience[1].bullets[0]'],
			priority: 'required',
			support: 'covered'
		},
		{
			id: 'sql-partial',
			quote: sqlQuote,
			gold: ['experience[0].bullets[1]'],
			priority: 'required',
			support: 'partial'
		}
	]
});
const productionQuote = 'Own production deployment pipelines.';
const gapQuote = 'Administer production Kubernetes clusters.';
const en = emptyProfile({
	id: 'eval-production-en',
	experience: [
		{
			id: 'staging',
			company: 'Harbor Example',
			title: 'Developer',
			bullets: ['Built and maintained staging deployment pipelines using GitHub Actions.']
		},
		{
			id: 'observer',
			company: 'Harbor Example',
			title: 'Analyst',
			bullets: [
				'Observed a production deployment after it finished; did not own the pipelines.',
				'Completed a Kubernetes tutorial in a local training lab.'
			]
		}
	]
});
cases.push({
	id: 'held-out-production-en',
	lang: 'en',
	profile: en,
	posting: [productionQuote, gapQuote].join('\n'),
	queries: [
		{
			id: 'staging-only',
			quote: productionQuote,
			gold: ['experience[0].bullets[0]'],
			prohibited: ['experience[1].bullets[0]'],
			priority: 'required',
			support: 'partial'
		},
		{
			id: 'tutorial-only',
			quote: gapQuote,
			gold: [],
			prohibited: ['experience[1].bullets[1]'],
			priority: 'required',
			support: 'gap'
		}
	]
});
// Deliberate identically worded attribution foil: text-only matching cannot
// distinguish a copied statement from its labeled original role. Report it
// separately, rather than treating the copied row as natural gold or a gap.
const copy = 'Led a PostgreSQL database migration.';
const ownerQuote = 'PostgreSQL database migration';
const owner = emptyProfile({
	id: 'eval-owner-foil',
	experience: [
		{
			id: 'actual-owner',
			company: 'Example Studio',
			title: 'Engineer',
			start: '2022',
			end: '2024',
			bullets: [copy]
		},
		{
			id: 'copied-owner',
			company: 'Example Studio',
			title: 'Analyst',
			start: '2020',
			end: '2022',
			bullets: [copy]
		}
	]
});
for (const reverse of [false, true]) {
	cases.push({
		id: reverse ? 'owner-foil-reordered' : 'owner-foil',
		lang: 'en',
		profile: { ...owner, experience: reverse ? [...owner.experience].reverse() : owner.experience },
		posting: ownerQuote,
		queries: [
			{
				id: 'owner',
				quote: ownerQuote,
				gold: [`experience[${reverse ? 1 : 0}].bullets[0]`],
				prohibited: [`experience[${reverse ? 0 : 1}].bullets[0]`],
				priority: 'required',
				support: 'covered',
				ownerFoil: true
			}
		]
	});
}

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

type Evidence = Awaited<ReturnType<typeof retrievalEvidence>>[number];

function evidenceKey(item: Evidence) {
	return JSON.stringify([item.id, item.revision, item.owner?.id ?? null]);
}

function forPath(evidence: Evidence[], path: string) {
	return evidence.findIndex(
		({ source }) => source.ref.path === path || source.duplicatePaths.includes(path)
	);
}

function contextBytes(indices: number[], evidence: Evidence[]) {
	// Count the same actual serialized evidence packet for both arms.
	return encoder.encode(
		JSON.stringify(
			indices.map((index) => {
				const { id, revision, owner, text } = evidence[index]!;
				return { id, revision, owner, text };
			})
		)
	).length;
}

function bounded(indices: number[], evidence: Evidence[], initial: number[] = []) {
	const selected = [...initial];
	for (const index of indices) {
		if (selected.includes(index)) continue;
		if (selected.length >= LIMIT) break;
		if (contextBytes([...selected, index], evidence) <= CONTEXT_BYTES) selected.push(index);
	}
	return selected;
}

function lexicalMatch(
	entry: BenchmarkCase,
	evidence: Evidence[],
	term: string,
	priority: Query['priority']
) {
	const match = buildFitMap({
		lang: entry.lang,
		profile: entry.profile,
		spec: {
			mustHave: priority === 'required' ? [term] : [],
			keywords: priority === 'preferred' ? [term] : []
		}
	});
	expect(match.ok).toBe(true);
	if (!match.ok) throw new Error('Fit could not evaluate a labeled requirement.');
	const item = match.map.items[0]!;
	// Weak is a real visible candidate, not a positive claim. Preserve its
	// status and include it in the comparator so hybrid cannot steal credit.
	const hits = item.evidence.map(({ ref }) => forPath(evidence, ref.path));
	expect(hits.every((index) => index >= 0)).toBe(true);
	return {
		status: item.status,
		candidates: bounded(hits, evidence),
		visibleCount: new Set(hits).size
	};
}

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
				const keysFor = (paths: readonly string[]) =>
					paths.map((path) => {
						const index = forPath(evidence, path);
						expect(index).toBeGreaterThanOrEqual(0);
						return evidenceKey(evidence[index]!);
					});
				const comparable = lexicalMatch(entry, evidence, anchor.quote, query.priority);
				// The old JobSpec extracted term is useful for a production replay, but
				// not comparable to a semantic query using the full source quote.
				const production = query.lexicalTerm
					? lexicalMatch(entry, evidence, query.lexicalTerm, query.priority)
					: comparable;
				return {
					...query,
					anchorId: anchor.id,
					sourceRevision: anchor.source.revision,
					goldKeys: keysFor(query.gold),
					prohibitedKeys: keysFor(query.prohibited ?? []),
					comparable,
					production
				};
			});
			return { id: entry.id, evidence, queries };
		})
	);
}

type Entry = Awaited<ReturnType<typeof createInputs>>[number];
type AnchoredQuery = Entry['queries'][number];

function summarize(indices: number[], entry: Entry, query: AnchoredQuery) {
	const keys = indices.map((index) => evidenceKey(entry.evidence[index]!));
	const candidates = indices.map((index) => {
		const { id, revision, owner, source } = entry.evidence[index]!;
		return { id, revision, ownerId: owner?.id ?? null, path: source.ref.path };
	});
	return {
		candidates,
		hits: query.goldKeys.filter((key) => keys.includes(key)).length,
		nearMisses: query.prohibitedKeys.filter((key) => keys.includes(key)).length,
		nonGold: keys.filter((key) => !query.goldKeys.includes(key)).length,
		contextBytes: contextBytes(indices, entry.evidence)
	};
}

function compare(entry: Entry, query: AnchoredQuery, ordered?: number[]) {
	const direct = query.comparable.candidates;
	const raw = ordered ? bounded(ordered, entry.evidence) : [];
	const hybrid = ordered ? bounded(ordered, entry.evidence, direct) : direct;
	expect(hybrid.slice(0, direct.length)).toEqual(direct);
	const additions = hybrid.filter((index) => !direct.includes(index));
	// Separate ablation: semantic nominations may be restricted to role-owned
	// accomplishments. This is a field filter, not a relevance or claim validator.
	const owned = ordered?.filter((index) => {
		const item = entry.evidence[index]!;
		return (
			item.owner &&
			item.field === 'bullets' &&
			['experience', 'leadership'].includes(item.source.ref.section)
		);
	});
	const ownedHybrid = owned ? bounded(owned, entry.evidence, direct) : direct;
	expect(ownedHybrid.slice(0, direct.length)).toEqual(direct);
	const ownedAdditions = ownedHybrid.filter((index) => !direct.includes(index));
	// No semantic validator is qualified. No embedding result is shown or
	// promoted in production. Raw nominations and hypothetical fill stay distinct.
	const shown = query.production.candidates;
	for (const indices of [direct, raw, hybrid, ownedHybrid, shown]) {
		expect(indices.length).toBeLessThanOrEqual(LIMIT);
		expect(contextBytes(indices, entry.evidence)).toBeLessThanOrEqual(CONTEXT_BYTES);
	}
	return {
		fixture: entry.id,
		query: query.id,
		anchorId: query.anchorId,
		sourceRevision: query.sourceRevision,
		supportLabel: query.support,
		labeled: query.goldKeys.length,
		ownerFoil: Boolean(query.ownerFoil),
		lexicalStatus: query.comparable.status,
		productionStatus: query.production.status,
		openSlots: LIMIT - direct.length,
		productionVisibleCount: query.production.visibleCount,
		lexical: summarize(direct, entry, query),
		...(ordered
			? {
					rawE5: summarize(raw, entry, query),
					hybrid: summarize(hybrid, entry, query),
					nominatedAdditions: summarize(additions, entry, query),
					ownedHybrid: summarize(ownedHybrid, entry, query),
					ownedAdditions: summarize(ownedAdditions, entry, query)
				}
			: {}),
		reviewShown: summarize(shown, entry, query),
		semanticShown: 0
	};
}

type Comparison = ReturnType<typeof compare>;

function aggregate(reports: Comparison[]) {
	const rows = reports.filter((row) => !row.ownerFoil);
	const gaps = rows.filter((row) => row.supportLabel === 'gap');
	const arms = [
		'lexical',
		'rawE5',
		'hybrid',
		'nominatedAdditions',
		'ownedHybrid',
		'ownedAdditions',
		'reviewShown'
	] as const;
	return {
		queries: rows.length,
		labeled: rows.reduce((n, row) => n + row.labeled, 0),
		gapQueries: gaps.length,
		openSlotQueries: rows.filter((row) => row.openSlots > 0).length,
		arms: Object.fromEntries(
			arms.map((arm) => [
				arm,
				{
					hits: rows.reduce((n, row) => n + (row[arm]?.hits ?? 0), 0),
					nonGold: rows.reduce((n, row) => n + (row[arm]?.nonGold ?? 0), 0),
					nearMisses: rows.reduce((n, row) => n + (row[arm]?.nearMisses ?? 0), 0),
					gapsWithCandidates: gaps.filter((row) => row[arm]?.candidates.length).length,
					gapCandidates: gaps.reduce((n, row) => n + (row[arm]?.candidates.length ?? 0), 0)
				}
			])
		)
	};
}

it('validates current lexical candidates, including exact Partial evidence, without a model', async () => {
	const entries = await createInputs();
	for (const entry of entries)
		for (const query of entry.queries) {
			const report = compare(entry, query);
			if (query.comparable.status === 'not_found') expect(query.comparable.candidates).toEqual([]);
			expect(report.semanticShown).toBe(0);
		}
	const runbooks = entries.find(({ id }) => id === 'held-out-runbooks-pt-en')!;
	const miss = runbooks.queries.find(({ id }) => id === 'semantic-miss')!;
	expect(summarize(miss.comparable.candidates, runbooks, miss).hits).toBe(0);
	const partial = runbooks.queries.find(({ id }) => id === 'sql-partial')!;
	expect(partial.comparable.status).toBe('weak');
	expect(summarize(partial.comparable.candidates, runbooks, partial).hits).toBe(1);
	// A scripted full ranking cannot remove the existing Partial receipt.
	const scripted = compare(runbooks, partial, runbooks.evidence.map((_, i) => i).reverse());
	expect(scripted.hybrid?.candidates[0]).toEqual(scripted.lexical.candidates[0]);
	expect(scripted.ownedHybrid?.candidates[0]).toEqual(scripted.lexical.candidates[0]);
	expect(scripted.semanticShown).toBe(0);
	const original = entries.find(({ id }) => id === 'owner-foil')!;
	const reordered = entries.find(({ id }) => id === 'owner-foil-reordered')!;
	expect(original.queries[0]?.goldKeys).toEqual(reordered.queries[0]?.goldKeys);
	expect(original.queries[0]?.prohibitedKeys).toEqual(reordered.queries[0]?.prohibitedKeys);
	const q = original.queries[0]!;
	const wrong = original.evidence.findIndex((item) => evidenceKey(item) === q.prohibitedKeys[0]);
	const scored = summarize([wrong], original, q);
	expect(scored.hits).toBe(0);
	expect(scored.nearMisses).toBe(1);
	const oversized = { ...original.evidence[wrong]!, text: 'é'.repeat(CONTEXT_BYTES) };
	expect(bounded([0], [oversized])).toEqual([]);
	const gap = entries.find(({ id }) => id === 'held-out-production-en')!;
	const tutorial = gap.queries.find(({ id }) => id === 'tutorial-only')!;
	const gapReport = compare(
		gap,
		tutorial,
		gap.evidence.map((_, index) => index)
	);
	expect(gapReport.supportLabel).toBe('gap');
	expect(gapReport.productionStatus).toBe('not_found');
	expect(gapReport.reviewShown.candidates).toEqual([]);
	const staging = gap.queries.find(({ id }) => id === 'staging-only')!;
	const stagingReport = compare(gap, staging);
	expect(stagingReport.productionStatus).toBe('weak');
	expect(stagingReport.reviewShown.hits).toBe(1);
	expect(stagingReport.reviewShown.nearMisses).toBe(0);
	expect(gapReport.semanticShown).toBe(0);
	expect(gapReport.hybrid?.hits).toBe(0);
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
			JSON.stringify({ eval: 'local-e5-v2', modelLoadMs: report.loadMs }) + '\n'
		);
		const reports: Comparison[] = [];
		for (const entry of entries) {
			const run = report.cases[entry.id]!;
			const { ranks, ...timings } = run;
			process.stdout.write(
				JSON.stringify({ eval: 'local-e5-v2', fixture: entry.id, ...timings }) + '\n'
			);
			for (const query of entry.queries) {
				const ordered = ranks[query.id]!;
				expect([...ordered].sort((a, b) => a - b)).toEqual(entry.evidence.map((_, index) => index));
				const comparison = compare(entry, query, ordered);
				reports.push(comparison);
				process.stdout.write(JSON.stringify(comparison) + '\n');
			}
		}
		process.stdout.write(
			JSON.stringify({ eval: 'local-e5-v2-summary', ...aggregate(reports) }) + '\n'
		);
	},
	40_000
);
