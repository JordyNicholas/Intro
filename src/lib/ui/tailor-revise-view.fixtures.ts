import { CURATED_TEMPLATES, type CvTemplate } from '$lib/domain/template';
import { listLetterTemplates, type LetterTemplate } from '$lib/domain/letter-template';

/** Test-only catalog slices. Do not import from product UI. */
export const TAILOR_REVISE_FIXTURES = {
	cvTemplates: CURATED_TEMPLATES.slice(0, 2) as CvTemplate[],
	letterTemplates: listLetterTemplates().slice(0, 2) as LetterTemplate[]
};
