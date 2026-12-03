import { Packer } from 'docx';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { createLetterDocument } from './export';

it.each([
	{ length: 'brief', nameSize: 28, bodySize: 21, line: 284, gap: 80 },
	{ length: 'concise', nameSize: 30, bodySize: 22, line: 308, gap: 100 },
	{ length: 'standard', nameSize: 32, bodySize: 22, line: 330, gap: 120 }
] as const)('uses the saved $length letter typography in DOCX', async (metrics) => {
	const html =
		'<div data-letter-length="standard"><h1>Alex Rivera</h1><p>I reconciled inventory reports.</p></div>';
	const doc = createLetterDocument(html, 'standard', {
		templateId: 'harvard-mcs',
		length: metrics.length
	});
	const archive = await JSZip.loadAsync(await Packer.toBuffer(doc));
	const xml = await archive.file('word/document.xml')!.async('string');
	const paragraphs = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
	const name = paragraphs.find((paragraph) => paragraph.includes('Alex Rivera'));
	const body = paragraphs.find((paragraph) => paragraph.includes('I reconciled inventory'));
	expect(name).toContain(`<w:sz w:val="${metrics.nameSize}"/>`);
	expect(body).toContain(`<w:sz w:val="${metrics.bodySize}"/>`);
	const spacing = body?.match(/<w:spacing\b[^>]*\/>/)?.[0];
	expect(spacing).toContain(`w:line="${metrics.line}"`);
	expect(spacing).toContain('w:lineRule="atLeast"');
	expect(spacing).toContain(`w:after="${metrics.gap}"`);
});
