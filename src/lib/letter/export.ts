import type { LetterDraftLayout } from '$lib/domain/draft-layout';
import { letterLengthFromHtml } from '$lib/export/draft-layout';
import { Document, Packer, Paragraph, TextRun, type FileChild } from 'docx';
import { letterLengthStyle, type LetterLength } from '$lib/export/doc-chrome';
import { htmlToLetterLines } from '$lib/export/html-lines';
import { docxPage, templateIdFromHtml } from '$lib/export/paper';
import { downloadLetterPdf as downloadPdf, printLaidOutHtml } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';

export function createLetterDocument(
	html: string,
	length?: LetterLength,
	layout?: LetterDraftLayout
): Document {
	const resolved = layout?.length ?? length ?? letterLengthFromHtml(html) ?? 'standard';
	const chrome = letterLengthStyle(resolved);
	const templateId = layout?.templateId ?? templateIdFromHtml(html);
	const lines = htmlToLetterLines(html);
	const children: FileChild[] = lines.map(({ text, title, heading, bold, right }) => {
		const isTitle = Boolean(title);
		const isHeading = Boolean(heading) && !isTitle;
		const body = right ? `${text}    ${right}` : text;
		return new Paragraph({
			spacing: {
				after: isTitle ? 120 : isHeading ? 100 : chrome.docxAfter
			},
			children: [
				new TextRun({
					text: body,
					font: 'Times New Roman',
					size: isTitle ? 28 : isHeading ? 22 : 22,
					bold: isTitle || isHeading || bold
				})
			]
		});
	});
	return new Document({
		sections: [
			{
				properties: { page: docxPage('letter', templateId) },
				children
			}
		]
	});
}

export async function downloadLetterDocx(options: {
	html: string;
	filename: string;
	length?: LetterLength;
	layout?: LetterDraftLayout;
}): Promise<void> {
	const doc = createLetterDocument(options.html, options.length, options.layout);
	const blob = await Packer.toBlob(doc);
	await saveBlob(
		blob,
		options.filename.endsWith('.docx') ? options.filename : `${options.filename}.docx`
	);
}

export async function downloadLetterPdf(options: {
	html: string;
	filename: string;
	length?: LetterLength;
	layout?: LetterDraftLayout;
}): Promise<void> {
	await downloadPdf({
		...options,
		letterLength: options.length ?? letterLengthFromHtml(options.html) ?? 'standard'
	});
}

/** Browser print dialog for the same sheet the preview draws. */
export async function printLetterHtml(
	html: string,
	title: string,
	layout?: LetterDraftLayout
): Promise<void> {
	await printLaidOutHtml({ html, title, kind: 'letter', layout });
}
