import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { Document, Packer, Paragraph } from 'docx';
import { expect, it } from 'vitest';
import { getDocumentProxy, extractText } from 'unpdf';
import { extractTextFromFile, extractTextFromPdf } from './parse-document';
import { readCvLayout } from './cv-layout';
import { DOCUMENT_PAGE_LIMIT, DOCX_ENTRY_LIMIT, DOCX_PART_BYTE_LIMIT } from './document-limits';

it('preserves the previous merged PDF text and structural page order', async () => {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	for (const line of ['First role', 'Second role'])
		doc.addPage().drawText(line, { font, x: 100, y: 500 });
	const bytes = await doc.save();
	const old = await getDocumentProxy(new Uint8Array(bytes));
	try {
		const expected = await extractText(old, { mergePages: true });
		expect(await extractTextFromPdf(new Uint8Array(bytes))).toBe(expected.text);
	} finally {
		await old.loadingTask.destroy();
	}
	const layout = await readCvLayout(new Uint8Array(bytes), 'pdf');
	expect(layout.lines.map(({ page, text }) => ({ page, text }))).toEqual([
		{ page: 1, text: 'First role' },
		{ page: 2, text: 'Second role' }
	]);
});

it('rejects PDFs over the page limit before extracting their pages', async () => {
	const doc = await PDFDocument.create();
	for (let i = 0; i <= DOCUMENT_PAGE_LIMIT; i++) doc.addPage();
	const bytes = await doc.save();
	await expect(extractTextFromFile(new Uint8Array(bytes), 'fixture.pdf')).rejects.toMatchObject({
		code: 'document_page_limit'
	});
	await expect(readCvLayout(new Uint8Array(bytes), 'pdf')).rejects.toMatchObject({
		code: 'document_page_limit'
	});
});

it('retains valid DOCX content in both reading paths', async () => {
	const bytes = await Packer.toBuffer(
		new Document({
			sections: [
				{ children: [new Paragraph('Experience'), new Paragraph('Build reliable services.')] }
			]
		})
	);
	const text = await extractTextFromFile(new Uint8Array(bytes), 'fixture.docx');
	expect(text.text).toContain('Build reliable services.');
	const layout = await readCvLayout(new Uint8Array(bytes), 'docx');
	expect(layout.lines.map(({ text }) => text)).toEqual(['Experience', 'Build reliable services.']);
});

async function archive(fill: (zip: JSZip) => void) {
	const zip = new JSZip();
	zip.file('[Content_Types].xml', '<Types/>');
	zip.file('word/document.xml', '<document/>');
	fill(zip);
	return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

it('rejects an expanded archive part above the actual byte limit', async () => {
	const bytes = await archive((zip) =>
		zip.file('word/media/fixture.bin', new Uint8Array(DOCX_PART_BYTE_LIMIT + 1))
	);
	await expect(extractTextFromFile(bytes, 'fixture.docx')).rejects.toMatchObject({
		code: 'document_content_limit'
	});
	await expect(readCvLayout(bytes, 'docx')).rejects.toMatchObject({
		code: 'document_content_limit'
	});
});

it('bounds the number of archive parts before extracting them', async () => {
	const bytes = await archive((zip) => {
		for (let i = 0; i < DOCX_ENTRY_LIMIT; i++) zip.file('word/part' + i + '.xml', '<a/>');
	});
	await expect(extractTextFromFile(bytes, 'fixture.docx')).rejects.toMatchObject({
		code: 'document_content_limit'
	});
});

it('rejects files that are not DOCX packages even when the extension matches', async () => {
	const zip = new JSZip();
	zip.file('fixture.txt', 'not DOCX');
	const bytes = await zip.generateAsync({ type: 'uint8array' });
	await expect(extractTextFromFile(bytes, 'fixture.docx')).rejects.toMatchObject({
		code: 'invalid_document'
	});
});

it('bounds the total expanded content even when individual parts fit', async () => {
	const bytes = await archive((zip) => {
		for (let i = 0; i < 5; i++)
			zip.file('word/media/part' + i + '.bin', new Uint8Array(7 * 1024 * 1024));
	});
	await expect(extractTextFromFile(bytes, 'fixture.docx')).rejects.toMatchObject({
		code: 'document_content_limit'
	});
});
