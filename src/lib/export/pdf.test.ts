import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import JSZip from 'jszip';
import {
	PDFArray,
	PDFDict,
	PDFDocument,
	PDFName,
	PDFNumber,
	PDFString,
	StandardFonts
} from 'pdf-lib';
import { extractText } from 'unpdf';
import { createCvDocument } from '$lib/cv/export';
import { createLetterDocument } from '$lib/letter/export';
import { extractTextFromPdf } from '$lib/profile/parse-document';
import { htmlToCvLines, htmlToLetterLines, htmlToLines } from './html-lines';
import { marginsFor } from './paper';
import { buildPdfBytes, buildPdfDocument, layoutPdfLines, printShellHtml } from './pdf';

describe('html lines', () => {
	it('strips tags into paragraphs', () => {
		expect(htmlToLines('<p>Hello</p><p>World<br/>again</p>')).toEqual(['Hello', 'World', 'again']);
	});

	it('does not print editor emphasis markers inside a title or heading', () => {
		const html =
			'<h1><strong>Zoë Rivera</strong></h1><h2>Work <em>and</em> Study **Notes**</h2><p>Evidence</p>';
		expect(htmlToCvLines(html)).toEqual([
			{ text: 'Zoë Rivera', title: true, heading: true, bold: true },
			{ text: 'Work and Study **Notes**', heading: true, bold: true, keepWithNext: true },
			{ text: 'Evidence' }
		]);
		expect(htmlToLetterLines('<h1><em><strong>Zoë Rivera</strong></em></h1>')[0]).toMatchObject({
			text: 'Zoë Rivera',
			title: true,
			bold: true
		});
	});

	it('marks CV headings', () => {
		expect(htmlToCvLines('<h2>Experience</h2><p>Did things</p>')).toEqual([
			{ text: 'Experience', heading: true, bold: true, keepWithNext: true },
			{ text: 'Did things' }
		]);
	});

	it('promotes bold letter lead-in to title', () => {
		const lines = htmlToLetterLines('<p><strong>Ada Lovelace</strong></p><p>Dear team,</p>');
		expect(lines[0]).toMatchObject({ text: 'Ada Lovelace', title: true, bold: true });
		expect(lines[1]?.text).toBe('Dear team,');
	});

	it('keeps a role together and dates on the right', () => {
		const lines = htmlToCvLines(
			'<div class="doc-role"><p><strong>Acme</strong><span class="doc-dates">2022 – Present</span><br>Engineer</p><ul><li>Shipped it</li></ul></div>'
		);
		expect(lines[0]).toMatchObject({ text: 'Acme', right: '2022 – Present', keepWithNext: true });
		expect(lines.at(-1)?.keepWithNext).toBe(false);
		expect(lines.some((line) => line.keepWithNext)).toBe(true);
	});

	it('does not leave bold markers on a category skill line', () => {
		const lines = htmlToCvLines('<p><strong>Bancos de Dados:</strong> PostgreSQL</p>');
		expect(lines[0]?.text).toBe('Bancos de Dados: PostgreSQL');
		expect(lines[0]?.text).not.toContain('**');
	});

	it('rejoins a summary cut inside a leftover token', () => {
		const lines = htmlToCvLines('<p>Engenharia de Software. js) e o ecossistema AWS.</p>');
		expect(lines[0]?.text).toBe('Engenharia de Software.js) e o ecossistema AWS.');
		expect(lines[0]?.text).not.toMatch(/\.\s+js\)/);
	});

	it('keeps emphasis flags', () => {
		expect(htmlToCvLines('<p><em>quietly</em></p>')[0]).toMatchObject({
			text: 'quietly',
			italic: true
		});
	});
});

describe('buildPdfBytes', () => {
	it('writes PDF links only over visible email and web addresses', async () => {
		const email = 'alex+intro@example.com';
		const url = 'https://example.com/(cv)?a=1&b=2';
		const options = {
			lines: [{ text: `Contact ${email} (${url}).` }, { text: 'file:///example/cv.pdf' }],
			templateId: 'harvard-mcs'
		};
		const bytes = await buildPdfBytes(options);
		const pdf = await PDFDocument.load(bytes);
		const page = pdf.getPage(0);
		const links = page.node.Annots();
		expect(links?.size()).toBe(2);
		let previousRight = marginsFor('letter', options.templateId).left;
		for (const [index, href] of [`mailto:alex%2Bintro@example.com`, url].entries()) {
			const item = links!.lookup(index, PDFDict);
			expect(item.lookup(PDFName.of('Subtype'), PDFName).decodeText()).toBe('Link');
			const action = item.lookup(PDFName.of('A'), PDFDict);
			expect(action.lookup(PDFName.of('S'), PDFName).decodeText()).toBe('URI');
			expect(action.lookup(PDFName.of('URI'), PDFString).decodeText()).toBe(href);
			const rect = item.lookup(PDFName.of('Rect'), PDFArray);
			const [left, bottom, right, top] = rect
				.asArray()
				.map((value) => pdf.context.lookup(value, PDFNumber).asNumber());
			expect(left).toBeGreaterThan(previousRight);
			expect(right).toBeGreaterThan(left!);
			expect(top).toBeGreaterThan(bottom!);
			expect(right).toBeLessThan(page.getWidth() - 72);
			previousRight = right!;
		}
	});

	it('keeps a letter sign-off together on adjacent lines in PDF and DOCX', async () => {
		const html =
			'<p>Dear Hiring Team,</p><p>Thank you for your time.</p><p>Sincerely,<br>\nAlex Rivera</p>';
		const options = {
			lines: htmlToLetterLines(html),
			letterLength: 'standard',
			margin: { top: 360, right: 72, bottom: 360, left: 72 }
		} as const;
		const paint = await layoutPdfLines(options);
		expect(paint.pages.map((page) => page.texts.map((run) => run.text))).toEqual([
			['Dear Hiring Team,', 'Thank you for your time.'],
			['Sincerely,', 'Alex Rivera']
		]);
		const [salutation, body] = paint.pages[0]!.texts;
		const [signoff, name] = paint.pages[1]!.texts;
		expect(signoff!.baseline - name!.baseline).toBeCloseTo(16.5);
		expect(salutation!.baseline - body!.baseline).toBeCloseTo(22.5);

		const { bytes } = await buildPdfDocument(options);
		const { text: pages } = await extractText(bytes, { mergePages: false });
		expect(pages.map((page) => page.replace(/\s+/g, ' ').trim())).toEqual([
			'Dear Hiring Team, Thank you for your time.',
			'Sincerely, Alex Rivera'
		]);

		const archive = await JSZip.loadAsync(await Packer.toBuffer(createLetterDocument(html)));
		const xml = await archive.file('word/document.xml')!.async('string');
		const signoffParagraph = xml
			.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
			?.find((paragraph) => paragraph.includes('Sincerely,'));
		expect(signoffParagraph).toMatch(/Sincerely,[\s\S]*?<w:br\/>[\s\S]*?Alex Rivera/);
		expect(signoffParagraph).toContain('<w:keepLines/>');
	});

	it('keeps a CV section heading with its first entry in PDF and DOCX', async () => {
		const html = '<p>Earlier entry.</p><h2>Experience</h2><p>Reconciled inventory reports.</p>';
		const { bytes } = await buildPdfDocument({
			preset: 'cv',
			templateId: 'harvard-college',
			headingStyle: 'ruled',
			margin: { top: 364, right: 54, bottom: 364, left: 54 },
			lines: htmlToCvLines(html)
		});
		const { text: pages } = await extractText(bytes, { mergePages: false });
		expect(pages.map((text) => text.replace(/\s+/g, ' ').trim())).toEqual([
			'Earlier entry.',
			'Experience Reconciled inventory reports.'
		]);

		const docx = await Packer.toBuffer(createCvDocument(html));
		const archive = await JSZip.loadAsync(docx);
		const xml = await archive.file('word/document.xml')!.async('string');
		const heading = xml
			.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
			?.find((paragraph) => paragraph.includes('Experience'));
		expect(heading).toContain('<w:keepNext/>');
	});

	it.each([
		{ preset: 'letter', templateId: 'harvard-mcs', repeats: 7, minPages: 1 },
		{ preset: 'cv', templateId: 'br-estrategico', repeats: 220, minPages: 2 }
	] as const)(
		'keeps a long URL inside the $templateId page margins',
		async ({ preset, templateId, repeats, minPages }) => {
			const url = `https://example.com/portfolio/${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(repeats)}`;
			const text = `Portfolio ${url}`;
			const margin = marginsFor(preset, templateId);
			const options = { preset, templateId, lines: [{ text }] };
			const paint = await layoutPdfLines(options);
			const measure = await PDFDocument.create();
			const font = await measure.embedFont(StandardFonts.TimesRoman);
			expect(paint.pages.length).toBeGreaterThanOrEqual(minPages);
			for (const page of paint.pages) {
				expect(page.texts.length).toBeGreaterThan(0);
				for (const run of page.texts) {
					expect(run.x + font.widthOfTextAtSize(run.text, run.size)).toBeLessThanOrEqual(
						paint.pageWidth - margin.right + 0.01
					);
					expect(run.baseline).toBeGreaterThanOrEqual(margin.bottom);
				}
			}
			const bytes = await buildPdfBytes(options);
			const document = await PDFDocument.load(bytes);
			expect(document.getPageCount()).toBe(paint.pages.length);
			for (const [index, page] of document.getPages().entries()) {
				const annotations = page.node.Annots()!;
				// The first run is the preceding "Portfolio" label on its own line.
				expect(annotations.size()).toBe(paint.pages[index]!.texts.length - (index === 0 ? 1 : 0));
				for (const ref of annotations.asArray()) {
					const link = document.context.lookup(ref, PDFDict);
					const action = link.lookup(PDFName.of('A'), PDFDict);
					expect(action.lookup(PDFName.of('URI'), PDFString).decodeText()).toBe(url);
				}
			}
			expect((await extractTextFromPdf(bytes)).replace(/\s+/g, '')).toBe(text.replace(/\s+/g, ''));
		}
	);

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

	it('uses Times on the model page size, not Newsreader', async () => {
		const us = await buildPdfBytes({
			preset: 'cv',
			templateId: 'harvard-college',
			headingStyle: 'plain',
			lines: [{ text: 'Ada Lovelace', title: true, bold: true }]
		});
		const br = await buildPdfBytes({
			preset: 'cv',
			templateId: 'br-estrategico',
			headingStyle: 'ruled',
			lines: [
				{ text: 'Ana', title: true, bold: true },
				{ text: 'Experiência', heading: true, bold: true }
			]
		});
		const usText = Buffer.from(us).toString('latin1');
		const brText = Buffer.from(br).toString('latin1');
		expect(usText).not.toContain('Newsreader');
		expect(brText).not.toContain('Newsreader');
		const usDoc = await PDFDocument.load(us);
		const brDoc = await PDFDocument.load(br);
		expect(usDoc.getPage(0).getSize()).toMatchObject({ width: 612, height: 792 });
		expect(brDoc.getPage(0).getSize().width).toBeCloseTo(595.28, 1);
		expect(brDoc.getPage(0).getSize().height).toBeCloseTo(841.89, 1);
		const fontNames = [...usDoc.context.enumerateIndirectObjects()]
			.map(([, obj]) => obj.toString())
			.join('\n');
		expect(fontNames).toMatch(/Times/);
		expect(fontNames).not.toMatch(/Newsreader/);
	});

	it('keeps an education date on the same page as the course', async () => {
		const margin = { top: 400, right: 54, bottom: 400, left: 54 };
		const paint = await layoutPdfLines({
			preset: 'cv',
			templateId: 'br-estrategico',
			headingStyle: 'ruled',
			margin,
			lines: [
				{ text: 'Earlier course that fills the last open line.' },
				{ text: 'Técnico em Informática', bold: true, keepWithNext: true },
				{ text: '2015 - 2016' }
			]
		});
		const pageOf = (text: string) =>
			paint.pages.findIndex((sheet) => sheet.texts.some((run) => run.text.includes(text)));
		const course = pageOf('Técnico em Informática');
		const date = pageOf('2015 - 2016');
		const earlier = pageOf('Earlier course');
		expect(course).toBeGreaterThanOrEqual(0);
		expect(date).toBe(course);
		expect(course).not.toBe(earlier);
	});

	it('builds a print document with the same text and page size as the PDF', async () => {
		const paint = await layoutPdfLines({
			preset: 'cv',
			templateId: 'br-estrategico',
			lines: [{ text: 'Ana Exemplo', title: true, bold: true }]
		});
		const html = printShellHtml(paint, 'CV');
		expect(html).toContain('Ana Exemplo');
		expect(html).toContain('size: A4');
		expect(html).not.toContain('about:blank');
		const letter = await layoutPdfLines({
			preset: 'cv',
			templateId: 'harvard-college',
			lines: [{ text: 'Ada Lovelace', title: true, bold: true }]
		});
		expect(printShellHtml(letter, 'CV')).toContain('size: letter');
	});
});
