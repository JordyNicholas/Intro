import type { PromptModule } from './types';

export type ExtractJobSpecContext = {
	source: 'url' | 'paste';
	url?: string;
	rawText: string;
	jobTitle?: string;
	companyName?: string;
	location?: string;
};

export const extractJobSpecPrompt: PromptModule<ExtractJobSpecContext> = {
	step: 'extract_job_spec',
	version: '1',
	useGuardrails: true,
	instructions: [
		'STEP: Extract an editable JobSpec from a job posting (map the role, not the candidate).',
		'Return only posting requirements: keywords (skills/vocabulary), mustHave (explicit requirements), and a short excerpt.',
		'Also return role, company, and language (en|pt) when they are explicit in the text.',
		'JobSpec is vocabulary for tailor_cv overlap. Never treat mustHave or keywords as facts about a candidate.',
		'Do not invent requirements, employers, or a biography. Drop UI chrome, cookies, and "this button" copy.',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			keywords: { type: 'array', items: { type: 'string' } },
			mustHave: { type: 'array', items: { type: 'string' } },
			excerpt: { type: 'string' },
			role: { type: 'string' },
			company: { type: 'string' },
			language: { type: 'string', enum: ['en', 'pt'] }
		},
		required: ['keywords', 'mustHave', 'excerpt'],
		additionalProperties: false
	},
	buildContext: (input) => ({
		source: input.source,
		url: input.url,
		jobTitle: input.jobTitle,
		companyName: input.companyName,
		location: input.location,
		rawText: input.rawText.slice(0, 20_000)
	})
};
