import type { CvSectionId } from '$lib/domain/template';
import type { PromptModule } from './types';

export type TailorCvContext = {
	lang: 'en' | 'pt';
	templateId: string;
	templateName: string;
	sectionOrder: CvSectionId[];
	jobTitle?: string;
	companyName?: string;
	allowlist: string[];
	draftSections: { id: CvSectionId; heading: string; body: string }[];
	headerLines: string[];
};

export const tailorCvPrompt: PromptModule<TailorCvContext> = {
	step: 'tailor_cv',
	useGuardrails: true,
	instructions: [
		'You rewrite a CV for this specific job using the given template section order.',
		'Preserve every factual claim from the allowlist; you may reorder bullets and tighten wording for relevance.',
		'Do not add empty sections. Do not invent metrics or employers.',
		'Return JSON: { "headerLines": string[], "sections": [{ "id": string, "body": string }] }.',
		'Section bodies are plain text; use newlines between roles and "- " for bullets.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			headerLines: { type: 'array', items: { type: 'string' } },
			sections: {
				type: 'array',
				items: {
					type: 'object',
					properties: {
						id: { type: 'string' },
						body: { type: 'string' }
					},
					required: ['id', 'body']
				}
			}
		},
		required: ['headerLines', 'sections'],
		additionalProperties: false
	},
	buildContext: (input) => ({
		lang: input.lang,
		templateId: input.templateId,
		templateName: input.templateName,
		sectionOrder: input.sectionOrder,
		jobTitle: input.jobTitle,
		companyName: input.companyName,
		allowlist: input.allowlist,
		headerLines: input.headerLines,
		draftSections: input.draftSections
	})
};
