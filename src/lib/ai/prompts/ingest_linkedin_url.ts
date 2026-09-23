import type { PromptModule } from './types';

export type IngestLinkedinUrlContext = {
	url: string;
	fetchedText: string;
	lang?: 'en' | 'pt';
};

export const ingestLinkedinUrlPrompt: PromptModule<IngestLinkedinUrlContext> = {
	step: 'ingest_linkedin_url',
	useGuardrails: true,
	instructions: [
		'Structure a Profile from LinkedIn (or personal site) page text.',
		'LinkedIn fetches are best-effort and often incomplete — prefer omission over invention.',
		'Map headline, about, experience, education, skills when present.',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			identity: { type: 'object' },
			summary: { type: 'string' },
			experience: { type: 'array' },
			education: { type: 'array' },
			skills: { type: 'array', items: { type: 'string' } },
			languages: { type: 'array', items: { type: 'string' } },
			links: { type: 'array', items: { type: 'string' } },
			needs_user_input: { type: 'array', items: { type: 'string' } }
		},
		required: ['identity', 'experience', 'education', 'skills']
	},
	buildContext: (input) => ({
		source: 'linkedin_url',
		url: input.url,
		lang: input.lang ?? 'en',
		fetchedText: input.fetchedText.slice(0, 24_000)
	})
};
