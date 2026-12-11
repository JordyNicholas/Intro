import type { CvSectionId } from '$lib/domain/template';
import type { JobSpec } from '$lib/job/job-spec';
import type { PromptModule } from './types';

export type TailorCvContext = {
	lang: 'en' | 'pt';
	templateId: string;
	templateName: string;
	sectionOrder: CvSectionId[];
	/** Editorial writing rules from the chosen CV model. */
	templateGuidance?: string[];
	/** Full Markdown contract body (templates/{cv}/<id>/v1/INSTRUCTION.md). */
	templateInstruction?: string;
	/** Explicit relationship: who is applying, to what, at which company */
	candidateName?: string;
	candidateHeadline?: string;
	jobTitle?: string;
	companyName?: string;
	jobKeywords?: string[];
	/** Derived posting overlap — beside templateInstruction; not a candidate allowlist. */
	jobSpec?: JobSpec;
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
	version: '2',
	useGuardrails: true,
	instructions: [
		'STEP: Tailor a CV for this specific application.',
		'You are relating three inputs: the candidate profile (draft + allowlist), the job, and the company briefing.',
		'When templateInstruction is present, follow that Markdown contract (voice, layout rules, exemplars). templateGuidance is a short bullet fallback of the same rules.',
		'Use jobSpec for overlap with the posting (keywords, mustHave, excerpt). Use templateInstruction for voice and layout. Never treat mustHave as a fact about the candidate.',
		'Follow templateGuidance as editorial rules for this CV model (tone, density of bullets, section emphasis) — still never invent facts.',
		'Emphasize experience and skills that overlap jobSpec.mustHave, job keywords, and briefing themes — reorder and tighten; do not invent.',
		'Write all headings and body text in lang (en or pt) only — do not mix languages.',
		'Keep each bullet as one complete sentence on a single "- " line; do not soft-wrap mid-bullet across lines.',
		'Use formal professional wording. Keep the template section order.',
		'Do not add empty sections. Do not invent metrics or employers.',
		'Return JSON: { "headerLines": string[], "sections": [{ "id": string, "title": string, "content": string, "claims": [{ "text": string, "supported": boolean, "sourceRef"?: string, "span"?: { "start": number, "end": number } | null }] }] }.',
		'content is markdown. Use newlines between roles and "- " for bullets.',
		'sourceRef is a stable path into the candidate history (experience[2], skills[0]). Never mark a job-required skill as supported unless it appears in that history.',
		'A legacy "body" string is accepted as an alias for content.'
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
						title: { type: 'string' },
						content: { type: 'string' },
						body: { type: 'string' },
						claims: {
							type: 'array',
							items: {
								type: 'object',
								properties: {
									text: { type: 'string' },
									supported: { type: 'boolean' },
									sourceRef: { type: 'string' },
									span: {
										anyOf: [
											{
												type: 'object',
												properties: {
													start: { type: 'integer' },
													end: { type: 'integer' }
												},
												required: ['start', 'end']
											},
											{ type: 'null' }
										]
									}
								},
								required: ['text', 'supported']
							}
						}
					},
					required: ['id']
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
		templateGuidance: input.templateGuidance ?? [],
		templateInstruction: input.templateInstruction ?? null,
		jobSpec: input.jobSpec ?? null,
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

type GroundedCvContext = TailorCvContext & {
	experienceChoices?: ReadonlyArray<{ number: number; text: string }>;
};

/** Keep v2 reproducible for recorded evaluations; the live route uses the grounded variant. */
export const groundedTailorCvPrompt: PromptModule<GroundedCvContext> = {
	...tailorCvPrompt,
	version: '4',
	instructions: [
		tailorCvPrompt.instructions,
		'Intro renders the Experience section separately. Do not return that section or rewrite its entries.',
		'The finished CV has a hard maximum of two pages. Compress wording before removing relevant evidence. Preserve supported job terms, the exact ownership of work, dates, qualifications, figures and the selected model’s section order. Do not shrink fonts, copy keywords not supported by the candidate, or claim that a draft fits based on character count alone.',
		'Keep summaries short, use a targeted shortlist of skills, and retain relevant language levels, credentials or links when the chosen model calls for them.',
		'Return experienceOrder as an array of the offered numbers in preferred order, or [] for no preference.'
	].join(' '),
	schema: {
		...tailorCvPrompt.schema,
		properties: {
			...(tailorCvPrompt.schema.properties as Record<string, unknown>),
			experienceOrder: { type: 'array', items: { type: 'integer' }, maxItems: 24 }
		}
	},
	buildContext: (input) => ({
		...(tailorCvPrompt.buildContext(input) as Record<string, unknown>),
		experienceChoices: input.experienceChoices ?? []
	})
};
