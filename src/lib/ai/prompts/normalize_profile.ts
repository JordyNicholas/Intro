import type { PromptModule } from './types';

export type NormalizeProfileContext = {
	partialProfile: unknown;
	lang?: 'en' | 'pt';
};

export const normalizeProfilePrompt: PromptModule<NormalizeProfileContext> = {
	step: 'normalize_profile',
	version: '2',
	useGuardrails: true,
	instructions: [
		'Normalize the supplied identity, summary, skills, languages and links.',
		'Do not emit experience or education records; the application preserves the parsed history.',
		'Never add facts that are not already present.',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			identity: { type: 'object' },
			summary: { type: 'string' },
			skills: { type: 'array', items: { type: 'string' } },
			languages: { type: 'array', items: { type: 'string' } },
			links: { type: 'array', items: { type: 'string' } },
			needs_user_input: { type: 'array', items: { type: 'string' } }
		},
		required: ['identity', 'skills']
	},
	buildContext: (input) => ({
		lang: input.lang ?? 'en',
		partialProfile: input.partialProfile
	})
};
