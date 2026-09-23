import { describe, expect, it } from 'vitest';
import {
	CURATED_LETTER_TEMPLATES,
	getLetterTemplate,
	letterClose,
	letterSalutation,
	resolveLetterTemplateId
} from '$lib/domain/letter-template';

describe('letter templates', () => {
	it('registers reference-backed models with guidance and sources', () => {
		expect(CURATED_LETTER_TEMPLATES.map((t) => t.id).sort()).toEqual(
			[
				'br-formal',
				'europass-motivation',
				'harvard-mcs',
				'oxford-traditional',
				'stanford-career',
				'stanford-email'
			].sort()
		);
		for (const t of CURATED_LETTER_TEMPLATES) {
			expect(t.guidance.length).toBeGreaterThan(0);
			expect(t.slots.length).toBeGreaterThan(0);
			expect(t.source?.org).toBeTruthy();
			expect(t.targetParagraphs.min).toBeLessThanOrEqual(t.targetParagraphs.max);
		}
	});

	it('falls back to harvard-mcs and remaps legacy ids', () => {
		expect(getLetterTemplate('missing').id).toBe('harvard-mcs');
		expect(getLetterTemplate(undefined).id).toBe('harvard-mcs');
		expect(resolveLetterTemplateId('us-classic')).toBe('harvard-mcs');
		expect(resolveLetterTemplateId('concise')).toBe('stanford-email');
		expect(getLetterTemplate('us-classic').id).toBe('harvard-mcs');
	});

	it('resolves salutation and close by model + lang', () => {
		const ox = getLetterTemplate('oxford-traditional');
		expect(letterSalutation(ox, 'en')).toMatch(/Sir or Madam/i);
		expect(letterClose(ox, 'en')).toMatch(/faithfully/i);
		const br = getLetterTemplate('br-formal');
		expect(letterSalutation(br, 'pt')).toMatch(/equipe/i);
		expect(letterClose(br, 'pt')).toMatch(/Atenciosamente/i);
		const harvard = getLetterTemplate('harvard-mcs');
		expect(letterClose(harvard, 'en')).toMatch(/Sincerely/i);
	});
});
