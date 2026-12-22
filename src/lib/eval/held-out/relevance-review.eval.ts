import { expect, it } from 'vitest';
import type { LlmProvider } from '$lib/domain/ai-connection';
import { runRelevanceReview } from '$lib/retrieval/relevance-review';
import { RELEVANCE_CASES, relevanceFixture } from './relevance-review-fixtures';

it('reports bounded relevance review with scripted oracle labels, not live AI quality', async () => {
	let goldTotal = 0;
	let lexicalGold = 0;
	let reviewGold = 0;
	let nonGold = 0;
	let gapsWithSuggestions = 0;
	let abstentions = 0;
	for (const { lang, scenario, expected, relevant, expectedStatus } of RELEVANCE_CASES) {
		const input = await relevanceFixture(lang, scenario);
		const provider: LlmProvider = {
			id: 'scripted-label-oracle',
			completeJson: async <T>() =>
				({ judgments: expected.map((judgment, i) => ({ number: i + 1, judgment })) }) as T
		};
		const result = await runRelevanceReview(input, provider, () => input);
		if (result.kind !== 'complete') throw Error(result.kind);
		const gold = new Set(relevant.map((number) => input.nominations[number - 1]!.evidenceId));
		const selected = result.reviewOnly.map((row) => row.evidenceId);
		goldTotal += gold.size;
		lexicalGold += result.lexical.evidenceIds.filter((id) => gold.has(id)).length;
		reviewGold += selected.filter((id) => gold.has(id)).length;
		nonGold += selected.filter((id) => !gold.has(id)).length;
		if (scenario === 'gap' && selected.length) gapsWithSuggestions++;
		abstentions += result.judgments.filter((row) => row.judgment === 'abstain').length;
		expect(result.lexical.status).toBe(expectedStatus);
		expect(result.reviewOnly.map((row) => row.number)).toEqual(relevant);
		expect(result.reviewOnly.every((row) => row.kind === 'review_only')).toBe(true);
	}
	const report = {
		eval: 'bounded-relevance-review-v1',
		provider: 'scripted-label-oracle',
		cases: RELEVANCE_CASES.length,
		goldTotal,
		lexicalGold,
		reviewGold,
		nonGold,
		gapsWithSuggestions,
		abstentions
	};
	process.stdout.write(JSON.stringify(report) + '\n');
	expect(report).toMatchObject({
		goldTotal: 3,
		lexicalGold: 2,
		reviewGold: 3,
		nonGold: 0,
		gapsWithSuggestions: 0,
		abstentions: 3
	});
});
