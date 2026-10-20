import type { PromptModule } from './types';

export type ExtractJobContext = {
	source: 'url' | 'paste';
	url?: string;
	rawText: string;
};

export const extractJobPrompt: PromptModule<ExtractJobContext> = {
	step: 'extract_job',
	version: '1',
	useGuardrails: true,
	instructions: [
		'STEP: Extract structured job fields from a posting (map the job).',
		'This output feeds company briefing and CV/letter tailor steps — prefer precise, attributable facts.',
		'Return companyName, jobTitle, location, and keywords only when explicit in the text.',
		'proposedFacts must be short formal claims a candidate could honestly cite — not UI chrome.',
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
