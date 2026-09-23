import { Document, Packer, Paragraph, TextRun } from 'docx';
import { htmlToCvLines } from '$lib/export/html-lines';
import { downloadCvPdf as downloadPdf } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';
import { downloadLetterDocx, printLetterHtml } from '$lib/letter/export';

/** Reuse letter DOCX adapter for CV HTML. */
export async function downloadCvDocx(options: { html: string; filename: string }): Promise<void> {
	const name = options.filename.endsWith('.docx') ? options.filename : `${options.filename}.docx`;
	await downloadLetterDocx({ html: options.html, filename: name });
}

export async function downloadCvPdf(options: { html: string; filename: string }): Promise<void> {
	await downloadPdf(options);
}

/** Browser print dialog — fallback / preview path. */
export function printCvHtml(html: string, title: string): void {
	printLetterHtml(html, title);
}

/** Richer DOCX that preserves simple headings from CV HTML. */
export async function downloadCvDocxWithHeadings(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const lines = htmlToCvLines(options.html);

	const doc = new Document({
		sections: [
			{
				properties: {},
				children: lines.map(({ text, heading }) => {
					return new Paragraph({
						spacing: { after: heading ? 120 : 160 },
						children: [
							new TextRun({
								text,
								font: 'Calibri',
								size: heading ? 22 : 20,
								bold: heading,
								allCaps: heading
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
