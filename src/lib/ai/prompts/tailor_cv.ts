import type { CvSectionId } from '$lib/domain/template';
import type { PromptModule } from './types';

export type TailorCvContext = {
	lang: 'en' | 'pt';
	templateId: string;
	templateName: string;
	sectionOrder: CvSectionId[];
	/** Explicit relationship: who is applying, to what, at which company */
	candidateName?: string;
	candidateHeadline?: string;
	jobTitle?: string;
	companyName?: string;
	jobKeywords?: string[];
	/** Intermediate briefing from brief_company (may be empty). */
	companyBriefing?: {
		summary: string;
		themes: string[];
		toneNotes?: string;
	};
	allowlist: string[];
	draftSections: { id: CvSectionId; heading: string; body: string }[];
	headerLines: string[];
};

export const tailorCvPrompt: PromptModule<TailorCvContext> = {
	step: 'tailor_cv',
	useGuardrails: true,
	instructions: [
		'STEP: Tailor a CV for this specific application.',
		'You are relating three inputs: the candidate profile (draft + allowlist), the job, and the company briefing.',
		'Emphasize experience and skills that overlap the job keywords and briefing themes — reorder and tighten; do not invent.',
		'Use formal professional wording. Keep the template section order.',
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
		pipeline: 'profile + job + companyBriefing → tailored CV',
		lang: input.lang,
		templateId: input.templateId,
		templateName: input.templateName,
		sectionOrder: input.sectionOrder,
		relationship: {
			candidateName: input.candidateName,
			candidateHeadline: input.candidateHeadline,
			jobTitle: input.jobTitle,
			companyName: input.companyName,
			jobKeywords: input.jobKeywords ?? []
		},
		companyBriefing: input.companyBriefing ?? null,
		allowlist: input.allowlist,
		headerLines: input.headerLines,
		draftSections: input.draftSections
	})
};
