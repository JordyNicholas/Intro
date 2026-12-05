import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { PROFILE_REVIEW_SECTIONS, ProfileSchema } from '$lib/domain/profile';
import { mergeProfiles } from './merge';
import { resolveProfileReviewOrder } from './review-order';
import { structureProfileFromText } from './structure';
import { structureUploadedProfile } from './structure-upload';

const en = `Jamie Example
jamie@example.com
Education
Example College
Technical Skills:
TypeScript, SQL
Professional Summary
Builds reliable products
Work Experience
Engineer | Example Studio
2020 – Present
- Builds accessible interfaces
`;

const pt = `Rafa Exemplo
rafa@example.com
Idiomas
Português
Formação acadêmica
Universidade Exemplo
Competências técnicas
TypeScript
`;

function upload(text: string, filename = 'CV.docx', source: 'cv' | 'linkedin' = 'cv') {
	return structureUploadedProfile(text, { filename, kind: 'docx', source }).profile;
}

describe('CV section order for Profile Review', () => {
	it('keeps recognized headings in source order through profile validation and storage', () => {
		const profile = v.parse(ProfileSchema, JSON.parse(JSON.stringify(upload(en))));
		expect(profile.rawSources[0]?.cvSectionOrder).toEqual([
			'education',
			'skills',
			'summary',
			'experience'
		]);
		expect(resolveProfileReviewOrder(profile.rawSources)).toEqual({
			sections: [
				'identity',
				'education',
				'skills',
				'summary',
				'experience',
				'languages',
				'certifications',
				'links'
			],
			followsCv: true,
			sourceLabel: 'CV.docx'
		});
	});

	it('recognizes Portuguese headings and explicit contact placement', () => {
		const profile = upload(`${pt}\nDados de contato\nrafa@example.com`);
		expect(resolveProfileReviewOrder(profile.rawSources).sections.slice(0, 4)).toEqual([
			'languages',
			'education',
			'skills',
			'identity'
		]);
	});

	it('uses the default for old, ambiguous, or LinkedIn-only records', () => {
		const headingOnly = upload('Jamie Example\nEducation\nExample College\nSkills');
		const linkedIn = upload(en, 'LinkedIn.docx', 'linkedin');
		for (const p of [
			headingOnly,
			linkedIn,
			structureProfileFromText(en, { source: { kind: 'paste', label: 'Legacy profile' } })
		]) {
			expect(resolveProfileReviewOrder(p.rawSources)).toEqual({
				sections: PROFILE_REVIEW_SECTIONS,
				followsCv: false,
				sourceLabel: undefined
			});
		}
	});

	it('keeps the latest detected CV order through LinkedIn enrichment and re-import', () => {
		const pdf = upload(en, 'Original.docx');
		const revised = upload(pt, 'Revised.docx');
		const enriched = mergeProfiles(
			mergeProfiles(pdf, revised),
			upload(en, 'LinkedIn.docx', 'linkedin')
		);
		expect(resolveProfileReviewOrder(enriched.rawSources).sourceLabel).toBe('Revised.docx');
		const restored = mergeProfiles(enriched, pdf);
		expect(resolveProfileReviewOrder(restored.rawSources).sourceLabel).toBe('Original.docx');
		expect(restored.rawSources).toHaveLength(3);
	});
});
