import type { PromptModule } from './types';

export type ExtractJobContext = {
	source: 'url' | 'paste';
	url?: string;
	rawText: string;
};

export const extractJobPrompt: PromptModule<ExtractJobContext> = {
	step: 'extract_job',
	useGuardrails: true,
	instructions: [
		'Extract job target fields from a job posting.',
		'Return companyName, jobTitle, location, and a short keywords list only when explicit in the text.',
		'Also return proposed companyFacts as short factual claims (not UI chrome).',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			companyName: { type: 'string' },
			jobTitle: { type: 'string' },
			location: { type: 'string' },
			keywords: { type: 'array', items: { type: 'string' } },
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
		required: ['jobTitle', 'keywords', 'proposedFacts']
	},
	buildContext: (input) => ({
		source: input.source,
		url: input.url,
		rawText: input.rawText.slice(0, 20_000)
	})
};
