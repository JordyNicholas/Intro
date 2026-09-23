import type { PromptModule } from './types';

export type ExtractCompanyContext = {
	website?: string;
	notes?: string;
	pageText?: string;
	jobCompanyName?: string;
};

export const extractCompanyPrompt: PromptModule<ExtractCompanyContext> = {
	step: 'extract_company',
	useGuardrails: true,
	instructions: [
		'Extract proposed CompanyFact claims about the employer from website text and/or user notes.',
		'Prefer mission, product, market, and culture statements that a candidate might honestly reference.',
		'Drop navigation, cookies, and generic marketing fluff.',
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
