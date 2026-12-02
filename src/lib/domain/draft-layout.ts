import * as v from 'valibot';
import { LetterTemplateSchema } from './letter-template';
import { TemplateSchema } from './template';

export const CvDraftLayoutSchema = v.object({
	templateId: TemplateSchema.entries.id,
	density: TemplateSchema.entries.density,
	headingStyle: TemplateSchema.entries.headingStyle,
	layout: TemplateSchema.entries.layout
});

export const LetterDraftLayoutSchema = v.object({
	templateId: LetterTemplateSchema.entries.id,
	length: LetterTemplateSchema.entries.length
});

export type CvDraftLayout = v.InferOutput<typeof CvDraftLayoutSchema>;
export type LetterDraftLayout = v.InferOutput<typeof LetterDraftLayoutSchema>;
