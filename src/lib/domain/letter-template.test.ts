import { describe, expect, it } from 'vitest';
import {
	CURATED_LETTER_TEMPLATES,
	getLetterTemplate,
	letterClose,
	letterSalutation
} from '$lib/domain/letter-template';

describe('letter templates', () => {
	it('registers curated models with guidance', () => {
		expect(CURATED_LETTER_TEMPLATES.map((t) => t.id).sort()).toEqual(
			['br-formal', 'concise', 'uk-traditional', 'us-classic'].sort()
		);
		for (const t of CURATED_LETTER_TEMPLATES) {
			expect(t.guidance.length).toBeGreaterThan(0);
			expect(t.slots.length).toBeGreaterThan(0);
			expect(t.targetParagraphs.min).toBeLessThanOrEqual(t.targetParagraphs.max);
		}
	});

	it('falls back to us-classic', () => {
		expect(getLetterTemplate('missing').id).toBe('us-classic');
		expect(getLetterTemplate(undefined).id).toBe('us-classic');
	});

	it('resolves salutation and close by model + lang', () => {
		const uk = getLetterTemplate('uk-traditional');
		expect(letterSalutation(uk, 'en')).toMatch(/Sir or Madam/i);
		expect(letterClose(uk, 'en')).toMatch(/faithfully/i);
		const br = getLetterTemplate('br-formal');
		expect(letterSalutation(br, 'pt')).toMatch(/equipe/i);
		expect(letterClose(br, 'pt')).toMatch(/Atenciosamente/i);
	});
});
