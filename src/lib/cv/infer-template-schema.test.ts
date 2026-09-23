import { describe, expect, it } from 'vitest';
import {
	buildUploadedTemplate,
	inferTemplateSchemaFromText
} from './infer-template-schema';

describe('inferTemplateSchemaFromText', () => {
	it('maps heading order from a classic CV', () => {
		const text = `
Jane Doe
jane@example.com

Education
B.S. Computer Science

Experience
Software Engineer — Acme

Skills
TypeScript, Svelte
`;
		const inferred = inferTemplateSchemaFromText(text, { filename: 'jane-resume.pdf' });
		expect(inferred.sections).toEqual(['education', 'experience', 'skills']);
		expect(inferred.matchedHeadings).toContain('Education');
		expect(inferred.suggestedName).toContain('jane resume');
	});

	it('accepts BR / Europass-style headings', () => {
		const text = `
Resumo
Pitch curto

Experiência
Empresa X

Educação
USP

Habilidades
Python

Idiomas
EN, PT
`;
		const inferred = inferTemplateSchemaFromText(text);
		expect(inferred.sections).toEqual([
			'summary',
			'experience',
			'education',
			'skills',
			'languages'
		]);
	});

	it('falls back when no headings match', () => {
		const inferred = inferTemplateSchemaFromText('just a blob of prose without structure');
		expect(inferred.sections).toEqual(['experience', 'education', 'skills']);
		expect(inferred.matchedHeadings).toEqual([]);
	});
});

describe('buildUploadedTemplate', () => {
	it('builds kind uploaded with overrides', () => {
		const inferred = inferTemplateSchemaFromText('Experience\nEducation\n');
		const tpl = buildUploadedTemplate(inferred, {
			name: 'My model',
			sections: ['summary', 'experience']
		});
		expect(tpl.id).toBe('uploaded');
		expect(tpl.kind).toBe('uploaded');
		expect(tpl.name).toBe('My model');
		expect(tpl.sections).toEqual(['summary', 'experience']);
	});
});
