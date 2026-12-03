import type { LetterDraftLayout } from '$lib/domain/draft-layout';
import { letterLengthFromHtml } from '$lib/export/draft-layout';
import { Document, LineRuleType, Packer, Paragraph, TextRun } from 'docx';
import { letterLengthStyle, type LetterLength } from '$lib/export/doc-chrome';
import { htmlToLetterLines } from '$lib/export/html-lines';
import { docxPage, ptToTwip, templateIdFromHtml } from '$lib/export/paper';
import { downloadLetterPdf as downloadPdf, printLaidOutHtml } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';

export function createLetterDocument(
	html: string,
	length?: LetterLength,
	layout?: LetterDraftLayout
): Document {
	const resolved = layout?.length ?? length ?? letterLengthFromHtml(html) ?? 'standard';
	const { typography } = letterLengthStyle(resolved);
	const bodyAfter = ptToTwip(typography.afterBody);
	const bodyLine = ptToTwip(typography.body * typography.lineHeight);
	const templateId = layout?.templateId ?? templateIdFromHtml(html);
	const children: Paragraph[] = [];
	let runs: TextRun[] = [];
	let after = bodyAfter;
	for (const { text, title, heading, bold, right, lineBreakAfter } of htmlToLetterLines(html)) {
		const isTitle = Boolean(title);
		const isHeading = Boolean(heading) && !isTitle;
		const body = right ? `${text}    ${right}` : text;
		if (!runs.length) after = isTitle ? 120 : isHeading ? 100 : bodyAfter;
		runs.push(
			new TextRun({
				break: runs.length ? 1 : undefined,
				text: body,
				font: 'Times New Roman',
				size: 2 * (isTitle ? typography.title : typography.body),
				bold: isTitle || isHeading || bold
			})
		);
		if (lineBreakAfter) continue;
		children.push(
			new Paragraph({
				keepLines: runs.length > 1 ? true : undefined,
				spacing: { after, line: bodyLine, lineRule: LineRuleType.AT_LEAST },
				children: runs
			})
		);
		runs = [];
	}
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
