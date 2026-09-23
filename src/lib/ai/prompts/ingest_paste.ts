import type { PromptModule } from './types';

export type IngestPasteContext = {
	pastedText: string;
	lang?: 'en' | 'pt';
};

export const ingestPastePrompt: PromptModule<IngestPasteContext> = {
	step: 'ingest_paste',
	useGuardrails: true,
	instructions: [
		'Structure a Profile from pasted CV or LinkedIn text.',
		'Do not invent employers or dates missing from the paste.',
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
		source: 'paste',
		lang: input.lang ?? 'en',
		pastedText: input.pastedText.slice(0, 24_000)
	})
};
