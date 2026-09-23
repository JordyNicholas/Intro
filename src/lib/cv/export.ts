import { Document, Packer, Paragraph, TextRun } from 'docx';
import { cvDensityStyle, type CvDensity } from '$lib/export/doc-chrome';
import { htmlToCvLines } from '$lib/export/html-lines';
import { downloadCvPdf as downloadPdf } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';
import { downloadLetterDocx, printLetterHtml } from '$lib/letter/export';

function detectCvDensity(html: string, explicit?: CvDensity): CvDensity {
	if (explicit) return explicit;
	const m = html.match(/data-cv-density="(compact|balanced|air)"/);
	if (m?.[1] === 'compact' || m?.[1] === 'balanced' || m?.[1] === 'air') return m[1];
	return 'balanced';
}

/** Reuse letter DOCX adapter for CV HTML. */
export async function downloadCvDocx(options: {
	html: string;
	filename: string;
	density?: CvDensity;
}): Promise<void> {
	const name = options.filename.endsWith('.docx') ? options.filename : `${options.filename}.docx`;
	await downloadLetterDocx({ html: options.html, filename: name });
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

/** Browser print dialog — fallback / preview path. */
export function printCvHtml(html: string, title: string): void {
	printLetterHtml(html, title);
}

/** Richer DOCX that preserves headings from CV HTML, spaced by model density. */
export async function downloadCvDocxWithHeadings(options: {
	html: string;
	filename: string;
	density?: CvDensity;
}): Promise<void> {
	const density = detectCvDensity(options.html, options.density);
	const chrome = cvDensityStyle(density);
	const lines = htmlToCvLines(options.html);

	const doc = new Document({
		sections: [
			{
				properties: {},
				children: lines.map(({ text, heading, title, bold }) => {
					const isTitle = Boolean(title);
					const isHeading = Boolean(heading) && !isTitle;
					return new Paragraph({
						spacing: {
							after: isTitle
								? 120
								: isHeading
									? chrome.docxHeadingAfter
									: chrome.docxBodyAfter
						},
						children: [
							new TextRun({
								text,
								font: 'Calibri',
								size: isTitle ? 28 : isHeading ? 22 : 20,
								bold: isTitle || isHeading || bold,
								allCaps: isHeading
							})
						]
					});
				})
			}
		]
	});
	const blob = await Packer.toBlob(doc);
	const filename = options.filename.endsWith('.docx')
		? options.filename
		: `${options.filename}.docx`;
	await saveBlob(blob, filename);
}
