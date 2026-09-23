import { describe, expect, it } from 'vitest';
import { htmlToCvLines, htmlToLetterLines, htmlToLines } from './html-lines';
import { buildPdfBytes, buildPdfDocument } from './pdf';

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
			{ text: 'Experience', heading: true, bold: true },
			{ text: 'Did things' }
		]);
	});

	it('promotes bold letter lead-in to title', () => {
		const lines = htmlToLetterLines('<p><strong>Ada Lovelace</strong></p><p>Dear team,</p>');
		expect(lines[0]).toMatchObject({ text: 'Ada Lovelace', title: true, bold: true });
		expect(lines[1]?.text).toBe('Dear team,');
	});

	it('keeps emphasis flags', () => {
		expect(htmlToCvLines('<p><em>quietly</em></p>')[0]).toMatchObject({
			text: 'quietly',
			italic: true
		});
	});
});

describe('buildPdfBytes', () => {
	it('produces a non-empty PDF with cv preset', async () => {
		const bytes = await buildPdfBytes({
			preset: 'cv',
			lines: [
				{ text: 'Ada Lovelace', title: true, bold: true },
				{ text: 'Experience', heading: true, bold: true },
				{ text: 'Built analytical engines.', italic: true }
			]
		});
		expect(bytes.byteLength).toBeGreaterThan(100);
		expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe('%PDF');
	});

	it('embeds Newsreader brand fonts when available', async () => {
		const { branded, bytes } = await buildPdfDocument({
			preset: 'letter',
			lines: [{ text: 'Intro letter desk', title: true, bold: true }]
		});
		expect(branded).toBe(true);
		expect(bytes.byteLength).toBeGreaterThan(1000);
	});
});
