import type { PromptModule } from './types';

export type ExtractCompanyContext = {
	website?: string;
	notes?: string;
	pageText?: string;
	jobCompanyName?: string;
};

export const extractCompanyPrompt: PromptModule<ExtractCompanyContext> = {
	step: 'extract_company',
	version: '1',
	useGuardrails: true,
	instructions: [
		'STEP: Extract proposed CompanyFact claims from website text and/or user notes (map the company).',
		'These facts will be briefed and then used to tailor CV/letter — quality over quantity.',
		'Prefer mission, product, market, and culture statements that appear explicitly.',
		'Drop navigation, cookies, and generic marketing fluff. Formal wording in claims.',
		'Return JSON only: { "proposedFacts": [{ "claim": string, "sourceType": string }] }.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			proposedFacts: {
				type: 'array',
				items: {
					type: 'object',
					properties: {
						claim: { type: 'string' },
						sourceType: { type: 'string' }
					},
					required: ['claim']
				}
			}
		},
		required: ['proposedFacts']
	},
	buildContext: (input) => ({
		website: input.website,
		notes: input.notes,
		jobCompanyName: input.jobCompanyName,
		pageText: input.pageText?.slice(0, 16_000)
	})
};
