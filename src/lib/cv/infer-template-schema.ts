import type { CvSectionId, CvTemplate } from '$lib/domain/template';
import { ALL_SECTIONS } from '$lib/domain/template';

/** Heading aliases → canonical section ids (order of first match wins). */
const HEADING_ALIASES: { id: CvSectionId; patterns: RegExp }[] = [
	{
		id: 'summary',
		patterns: /^(summary|profile|objective|professional summary|about|about me|resumo|objetivo)\b/i
	},
	{
		id: 'experience',
		patterns:
			/^(experience|work experience|employment|professional experience|work history|career|experiência|experiencia|histórico profissional)\b/i
	},
	{
		id: 'education',
		patterns:
			/^(education|education and training|academic|formação|formacao|educação|educacao|escolaridade)\b/i
	},
	{
		id: 'leadership',
		patterns:
			/^(leadership|leadership & involvement|positions of responsibility|activities|volunteer|involvement|extracurricular|liderança|lideranca)\b/i
	},
	{
		id: 'skills',
		patterns:
			/^(skills|technical skills|core skills|competencies|competences|personal skills|habilidades|competências|competencias|ferramentas)\b/i
	},
	{
		id: 'languages',
		patterns: /^(languages|language skills|idiomas|línguas|linguas)\b/i
	},
	{
		id: 'links',
		patterns:
			/^(links|additional information|certifications|certificates|publications|portfolio|contact|contatos|certificações|certificacoes)\b/i
	}
];

export type InferredTemplateSchema = {
	sections: CvSectionId[];
	density: CvTemplate['density'];
	headingStyle: CvTemplate['headingStyle'];
	suggestedName: string;
	matchedHeadings: string[];
};

function normalizeLines(text: string): string[] {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((l) => l.replace(/\t/g, ' ').trim())
		.filter((l) => l.length > 0);
}

function matchSectionId(line: string): CvSectionId | null {
	const cleaned = line.replace(/:$/, '').trim();
	for (const { id, patterns } of HEADING_ALIASES) {
		if (patterns.test(cleaned)) return id;
	}
	return null;
}

/**
 * Infer a CV template schema (section order + light chrome) from extracted CV text.
 * Inspiration only — does not keep sample body content or pixel layout.
 */
export function inferTemplateSchemaFromText(
	text: string,
	options?: { filename?: string }
): InferredTemplateSchema {
	const lines = normalizeLines(text);
	const sections: CvSectionId[] = [];
	const matchedHeadings: string[] = [];

	for (const line of lines) {
		if (line.length > 60) continue;
		const id = matchSectionId(line);
		if (!id) continue;
		if (sections.includes(id)) continue;
		sections.push(id);
		matchedHeadings.push(line.replace(/:$/, '').trim());
	}

	// Fallback: if nothing matched, offer a sensible classic order (user can edit).
	const resolved = sections.length
		? sections
		: (['experience', 'education', 'skills'] as CvSectionId[]);

	const avgLen = lines.length === 0 ? 80 : lines.reduce((n, l) => n + l.length, 0) / lines.length;
	const density: CvTemplate['density'] =
		avgLen < 42 || lines.length > 80 ? 'compact' : avgLen > 70 ? 'air' : 'balanced';

	const capsHeadings = matchedHeadings.filter((h) => h === h.toUpperCase()).length;
	const headingStyle: CvTemplate['headingStyle'] =
		capsHeadings >= Math.ceil(matchedHeadings.length / 2) && matchedHeadings.length > 0
			? 'ruled'
			: 'plain';

	const baseName = options?.filename
		? options.filename
				.replace(/\.(pdf|docx)$/i, '')
				.replace(/[_-]+/g, ' ')
				.trim()
		: '';
	const suggestedName = baseName ? `Uploaded · ${baseName.slice(0, 48)}` : 'Uploaded model';

	return {
		sections: resolved.filter((id) => ALL_SECTIONS.includes(id)),
		density,
		headingStyle,
		suggestedName,
		matchedHeadings
	};
}

export function buildUploadedTemplate(
	inferred: InferredTemplateSchema,
	overrides?: Partial<Pick<CvTemplate, 'name' | 'sections' | 'density' | 'headingStyle'>>
): CvTemplate {
	const sections = overrides?.sections?.length ? overrides.sections : inferred.sections;
	return {
		id: 'uploaded',
		name: overrides?.name?.trim() || inferred.suggestedName,
		kind: 'uploaded',
		description:
			'Section order inferred from your uploaded CV (inspiration only — not a pixel clone).',
		sections: sections.length ? sections : ['experience', 'education', 'skills'],
		density: overrides?.density ?? inferred.density,
		headingStyle: overrides?.headingStyle ?? inferred.headingStyle,
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'Respect the uploaded model’s section order exactly.',
			'Keep formal professional wording; tighten for the job without inventing facts.',
			'Do not recreate sample employers, metrics, or layout from the uploaded file.'
		],
		source: {
			name: 'User-uploaded CV',
			org: 'Local file',
			url: '',
			notes: 'Structure reference only. Original file content is not stored as the template.'
		}
	};
}
