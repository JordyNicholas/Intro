import type { PromptModule } from './types';
import { tailorCvPrompt, type TailorCvContext } from './tailor_cv';
import { bundledCvWritingGuide, CV_WRITING_POLICY } from './cv-writing-policy';
import { PRODUCT_PREFACE } from './guardrails';

type GroundedCvContext = TailorCvContext & {
	experienceChoices?: ReadonlyArray<{ number: number; text: string }>;
};

/**
 * Keep v2 reproducible for recorded evaluations; the live route composes a
 * separate versioned, role-bound policy with a trusted bundled guide.
 */
export function groundedTailorCvPrompt(
	curatedTemplateId?: string,
	offeredSectionIds: readonly string[] = [
		'summary',
		'education',
		'leadership',
		'skills',
		'languages',
		'links'
	]
): PromptModule<GroundedCvContext> {
	const sectionIds = [...new Set(offeredSectionIds.filter((id) => id !== 'experience'))];
	const properties = tailorCvPrompt.schema.properties as Record<string, unknown>;
	const legacySections = properties.sections as { items: { properties: Record<string, unknown> } };
	const sectionProperties = legacySections.items.properties;
	return {
		...tailorCvPrompt,
		version: '6',
		useGuardrails: false,
		instructions: [
			PRODUCT_PREFACE,
			'STEP: Tailor a CV for this specific application.',
			CV_WRITING_POLICY,
			bundledCvWritingGuide(curatedTemplateId),
			'Return JSON: { "headerLines": string[], "sections": [{ "id": string, "title": string, "content": string, "claims": [{ "text": string, "supported": boolean, "sourceRef"?: string, "span"?: { "start": number, "end": number } | null }] }], "experienceOrder": number[] }.',
			'Copy headerLines exactly; Intro retains original identity and contact information. Use content only, never a body alias. Only return IDs in draftSections, at most once each. Education, leadership, languages and links must be copied verbatim or omitted so Intro retains the source. Skills may be a newline-separated selection or reordering of exact provided lines; keep provided language levels and supported required skills. Do not move an accomplishment to another section.',
			'Content is markdown. Use newlines and "- " for bullets. sourceRef identifies candidate history only. Never mark a job-required skill as supported unless it appears in that history.',
			'Return experienceOrder as offered numbers in preferred order, or [] for no preference.'
		]
			.filter(Boolean)
			.join('\n\n'),
		schema: {
			...tailorCvPrompt.schema,
			properties: {
				...properties,
				sections: {
					type: 'array',
					maxItems: sectionIds.length,
					items: {
						type: 'object',
						additionalProperties: false,
						properties: {
							id: { type: 'string', ...(sectionIds.length ? { enum: sectionIds } : {}) },
							title: sectionProperties.title,
							content: sectionProperties.content,
							claims: sectionProperties.claims
						},
						required: ['id', 'content']
					}
				},
				experienceOrder: { type: 'array', items: { type: 'integer' }, maxItems: 24 }
			}
		},
		buildContext: (input) => {
			const context = tailorCvPrompt.buildContext(input) as Record<string, unknown>;
			// The system already contains the trusted guide. Do not duplicate it
			// or include caller-supplied free-form guidance in the grounded request.
			delete context.templateGuidance;
			delete context.templateInstruction;
			return {
				...context,
				draftSections: input.draftSections.map(({ id, heading, body }) => ({
					id,
					heading,
					content: body
				})),
				experienceChoices: input.experienceChoices ?? []
			};
		}
	};
}
