import { Document, Packer, Paragraph, TextRun, type FileChild } from 'docx';
import { cvDensityStyle, type CvDensity } from '$lib/export/doc-chrome';
import { htmlToCvLines } from '$lib/export/html-lines';
import { docxPage, templateIdFromHtml } from '$lib/export/paper';
import { downloadCvPdf as downloadPdf } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';

function detectCvDensity(html: string, explicit?: CvDensity): CvDensity {
	if (explicit) return explicit;
	const m = html.match(/data-cv-density="(compact|balanced|air)"/);
	if (m?.[1] === 'compact' || m?.[1] === 'balanced' || m?.[1] === 'air') return m[1];
	return 'balanced';
}

export async function downloadCvDocx(options: {
	html: string;
	filename: string;
	density?: CvDensity;
}): Promise<void> {
	await downloadCvDocxWithHeadings(options);
}

export async function downloadCvPdf(options: {
	html: string;
	filename: string;
	density?: CvDensity;
}): Promise<void> {
	await downloadPdf({
		html: options.html,
		filename: options.filename,
		cvDensity: detectCvDensity(options.html, options.density)
	});
}

/** Browser print dialog for the same sheet the preview draws. */
export async function printCvHtml(html: string, title: string): Promise<void> {
	const { printLaidOutHtml } = await import('$lib/export/pdf');
	await printLaidOutHtml({ html, title, kind: 'cv' });
}

export function createCvDocument(html: string, density?: CvDensity): Document {
	const resolved = detectCvDensity(html, density);
	const chrome = cvDensityStyle(resolved);
	const templateId = templateIdFromHtml(html);
	const lines = htmlToCvLines(html);
	const children: FileChild[] = lines.map(({ text, heading, title, bold, right }) => {
		const isTitle = Boolean(title);
		const isHeading = Boolean(heading) && !isTitle;
		const body = right ? `${text}    ${right}` : text;
		return new Paragraph({
			spacing: {
				after: isTitle ? 120 : isHeading ? chrome.docxHeadingAfter : chrome.docxBodyAfter
			},
			children: [
				new TextRun({
					text: body,
					font: 'Times New Roman',
					size: isTitle ? 28 : isHeading ? 22 : 21,
					bold: isTitle || isHeading || bold,
					allCaps: isHeading
				})
			]
		});
	});
	return new Document({
		sections: [
			{
				properties: { page: docxPage('cv', templateId) },
				children
			}
		]
	});
}

/** Richer DOCX that preserves headings from CV HTML, spaced by model density. */
export async function downloadCvDocxWithHeadings(options: {
	html: string;
	filename: string;
	density?: CvDensity;
}): Promise<void> {
	const doc = createCvDocument(options.html, options.density);
	const blob = await Packer.toBlob(doc);
	const filename = options.filename.endsWith('.docx')
		? options.filename
		: `${options.filename}.docx`;
	await saveBlob(blob, filename);
}
