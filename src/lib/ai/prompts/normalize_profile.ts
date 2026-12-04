import type { PromptModule } from './types';

export type NormalizeProfileContext = {
	partialProfile: unknown;
	lang?: 'en' | 'pt';
};

export const normalizeProfilePrompt: PromptModule<NormalizeProfileContext> = {
	step: 'normalize_profile',
	version: '3',
	useGuardrails: true,
	instructions: [
		'Normalize the supplied location, headline, summary, skills, languages and links.',
		'Do not emit full name, email, or phone. The application keeps parsed contact fields, experience, and education unchanged.',
		'Never add facts that are not already present.',
		'Return JSON only matching the schema.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			identity: {
				type: 'object',
				properties: { location: { type: 'string' }, headline: { type: 'string' } }
			},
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
