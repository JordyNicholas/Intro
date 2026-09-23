import { describe, expect, it } from 'vitest';
import { htmlToCvLines, htmlToLines } from './html-lines';
import { buildPdfBytes } from './pdf';

describe('html lines', () => {
	it('strips tags into paragraphs', () => {
		expect(htmlToLines('<p>Hello</p><p>World<br/>again</p>')).toEqual([
			'Hello',
			'World',
			'again'
		]);
	});

	it('marks CV headings', () => {
		expect(htmlToCvLines('<h2>Experience</h2><p>Did things</p>')).toEqual([
			{ text: 'Experience', heading: true },
			{ text: 'Did things', heading: false }
		]);
	});
});

describe('buildPdfBytes', () => {
	it('produces a non-empty PDF', async () => {
		const bytes = await buildPdfBytes({
			lines: [
				{ text: 'Cover letter', heading: true },
				{ text: 'Dear Hiring Manager, I am writing to apply.' }
			]
		});
		expect(bytes.byteLength).toBeGreaterThan(100);
		expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe('%PDF');
	});
});
