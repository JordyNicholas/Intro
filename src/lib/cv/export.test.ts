import { Packer } from 'docx';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { createCvDocument } from './export';

describe('CV DOCX export', () => {
	it('keeps role metadata with the first achievement and lets later bullets flow', async () => {
		const document = createCvDocument(
			'<div class="doc-role"><p><strong>Rota Azul</strong><span class="doc-dates">2021 – 2026</span><br>Data Analyst</p><ul><li>Reconciled inventory reports.</li><li>Reviewed regional delivery totals.</li></ul></div>'
		);
		const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
		const xml = await archive.file('word/document.xml')!.async('string');
		const paragraphs = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
		const employer = paragraphs.find((paragraph) => paragraph.includes('Rota Azul'));
		const role = paragraphs.find((paragraph) => paragraph.includes('Data Analyst'));
		const achievement = paragraphs.find((paragraph) => paragraph.includes('Reconciled inventory'));

		expect(employer).toContain('<w:keepNext/>');
		expect(role).toContain('<w:keepNext/>');
		expect(achievement).toContain('<w:numPr>');
		expect(achievement).not.toContain('<w:keepNext/>');
	});

	it('writes achievement bullets as list paragraphs with a hanging indent', async () => {
		const document = createCvDocument(
			'<p>• Available for remote work</p><ul><li>Reconciled inventory reports.</li><li><p>Reviewed regional delivery totals.</p></li></ul>'
		);
		const archive = await JSZip.loadAsync(await Packer.toBuffer(document));
		const xml = await archive.file('word/document.xml')!.async('string');
		const numbering = await archive.file('word/numbering.xml')!.async('string');
		const paragraphs = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
		const achievement = paragraphs.find((paragraph) => paragraph.includes('Reconciled inventory'));
		const second = paragraphs.find((paragraph) => paragraph.includes('Reviewed regional'));
		const contact = paragraphs.find((paragraph) =>
			paragraph.includes('• Available for remote work')
		);
		expect(achievement).toContain('<w:numPr>');
		const listId = achievement?.match(/<w:numId w:val="(\d+)"\/>/)?.[1];
		expect(listId).toBeDefined();
		expect(second).toContain(`<w:numId w:val="${listId}"/>`);
		expect(achievement).not.toContain('• Reconciled');
		expect(contact).toBeDefined();
		expect(contact).not.toContain('<w:numPr>');

		const abstractId = numbering.match(
			new RegExp(`<w:num w:numId="${listId}"><w:abstractNumId w:val="(\\d+)"`)
		)?.[1];
		expect(abstractId).toBeDefined();
		const definition = numbering.match(
			new RegExp(`<w:abstractNum w:abstractNumId="${abstractId}"[^>]*>[\\s\\S]*?</w:abstractNum>`)
		)?.[0];
		expect(definition).toContain('<w:numFmt w:val="bullet"/>');
		expect(definition).toContain('<w:lvlText w:val="•"/>');
		expect(definition).toContain('<w:ind w:left="240" w:hanging="240"/>');
	});
});
