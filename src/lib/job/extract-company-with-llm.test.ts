import { describe, expect, it } from 'vitest';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact } from '$lib/domain/application';
import { extractCompanyWithLlm } from './extract-company-with-llm';

const pageText = 'Acme builds developer tools. Founded in 2012. Mission: make shipping safer.';

function heuristicFacts(): CompanyFact[] {
	return [
		{
			id: 'h1',
			claim: 'Acme builds developer tools',
			sourceType: 'company_site',
			status: 'proposed'
		}
	];
}

describe('extractCompanyWithLlm', () => {
	it('returns deterministic when corpus is empty', async () => {
		const heuristic = heuristicFacts();
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(): Promise<T> {
				throw new Error('should not be called');
			}
		};
		const { facts, via } = await extractCompanyWithLlm(heuristic, { provider });
		expect(via).toBe('deterministic');
		expect(facts).toEqual(heuristic);
	});

	it('keeps grounded LLM facts and merges heuristic extras', async () => {
		const heuristic = heuristicFacts();
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					proposedFacts: [
						{ claim: 'Founded in 2012', sourceType: 'about_page' },
						{ claim: 'Secret moon colony', sourceType: 'company_site' }
					]
				} as T;
			}
		};

		const { facts, via } = await extractCompanyWithLlm(heuristic, {
			provider,
			pageText,
			website: 'https://acme.example',
			jobCompanyName: 'Acme'
		});
		expect(via).toBe('llm');
		expect(facts.some((f) => f.claim === 'Founded in 2012')).toBe(true);
		expect(facts.some((f) => f.claim === 'Acme builds developer tools')).toBe(true);
		expect(facts.every((f) => !f.claim.includes('moon'))).toBe(true);
		expect(facts.find((f) => f.claim === 'Founded in 2012')?.via).toBe('llm');
		expect(facts.find((f) => f.claim === 'Acme builds developer tools')?.via).toBe(
			'deterministic'
		);
	});

	it('falls back to heuristic when provider throws', async () => {
		const heuristic = heuristicFacts();
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(): Promise<T> {
				throw new Error('boom');
			}
		};
		const { facts, via } = await extractCompanyWithLlm(heuristic, {
			provider,
			pageText
		});
		expect(via).toBe('deterministic');
		expect(facts).toEqual(heuristic);
	});
});
