import type { PromptModule } from './types';

export type NormalizeProfileContext = {
	partialProfile: unknown;
	lang?: 'en' | 'pt';
};

export const normalizeProfilePrompt: PromptModule<NormalizeProfileContext> = {
	step: 'normalize_profile',
	version: '1',
	useGuardrails: true,
	instructions: [
		'Normalize a partial Profile into a consistent shape.',
		'Deduplicate experience/education; keep chronologically sensible order when dates exist.',
		'Never add facts that are not already present.',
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
		lang: input.lang ?? 'en',
		partialProfile: input.partialProfile
	})
};
