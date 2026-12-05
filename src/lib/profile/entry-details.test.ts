import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { buildCvDraftForPrompt } from '$lib/cv/build';
import { getTemplate } from '$lib/cv/templates';
import { isWebLink, legacyLanguage, profileEntryLines } from './entry-details';
import { mergeProfiles } from './merge';

describe('optional profile entry details', () => {
	const profile = emptyProfile({
		skills: ['TypeScript', 'Test design'],
		languages: ['Portuguese', 'English (Native or Bilingual)'],
		links: ['https://example.com/portfolio'],
		entryDetails: {
			skills: [{ key: 'typescript', label: 'advanced' }],
			languages: [{ key: 'Portuguese', label: 'C1' }],
			links: [{ key: 'https://example.com/portfolio', label: 'Portfolio' }]
		}
	});

	it('keeps levels optional and localizes standard levels for the document', () => {
		expect(profileEntryLines(profile, 'skills', 'pt')).toEqual([
			'TypeScript (Avançado)',
			'Test design'
		]);
		expect(profileEntryLines(profile, 'languages', 'en')).toEqual([
			'Portuguese (C1)',
			'English (Native or Bilingual)'
		]);
		const result = buildCvDraftForPrompt({
			profile,
			template: getTemplate('blank'),
			sectionOrder: ['skills', 'languages', 'links'],
			lang: 'en'
		});
		expect(JSON.stringify(result.sections)).toContain('TypeScript (Advanced)');
		expect(JSON.stringify(result.sections)).toContain('Portfolio — https://example.com/portfolio');
	});

	it('keeps the author’s labels through a complementary import', () => {
		const merged = mergeProfiles(profile, emptyProfile({ skills: ['TypeScript', 'Svelte'] }));
		expect(profileEntryLines(merged, 'skills', 'en')).toEqual([
			'TypeScript (Advanced)',
			'Test design',
			'Svelte'
		]);
		expect(legacyLanguage('English (native)')).toEqual({ text: 'English', label: 'native' });
		expect(legacyLanguage('Portuguese (intermediate)')).toEqual({
			text: 'Portuguese',
			label: 'intermediate'
		});
		expect(legacyLanguage('Norwegian')).toEqual({ text: 'Norwegian', label: '' });
	});

	it('validates new link destinations while leaving legacy links readable', () => {
		expect(isWebLink('https://example.com/Projects')).toBe(true);
		expect(isWebLink('javascript:alert(1)')).toBe(false);
		expect(isWebLink('https://alice@example.com/')).toBe(false);
		expect(isWebLink('not a URL')).toBe(false);
	});
});
