import type { PromptModule } from './types';

export type TailorLetterContext = {
	lang: 'en' | 'pt';
	jobTitle?: string;
	companyName?: string;
	allowlist: string[];
	draftParagraphs: string[];
};

export const tailorLetterPrompt: PromptModule<TailorLetterContext> = {
	step: 'tailor_letter',
	useGuardrails: true,
	instructions: [
		'You rewrite cover-letter body paragraphs for clarity and fit to the job.',
		'Use ONLY facts in the allowlist and draft paragraphs.',
		'Keep salutation and sign-off out of the paragraphs array — body only.',
		'Return JSON: { "paragraphs": string[] } with 4-7 short paragraphs.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			paragraphs: { type: 'array', items: { type: 'string' } }
		},
		required: ['paragraphs'],
		additionalProperties: false
	},
	buildContext: (input) => ({
		lang: input.lang,
		jobTitle: input.jobTitle,
		companyName: input.companyName,
		allowlist: input.allowlist,
		draftParagraphs: input.draftParagraphs
	})
};
