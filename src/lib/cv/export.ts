import { Document, Packer, Paragraph, TextRun } from 'docx';
import { saveAs } from 'file-saver';
import { downloadLetterDocx, printLetterHtml } from '$lib/letter/export';

/** Reuse letter DOCX adapter for CV HTML. */
export async function downloadCvDocx(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const name = options.filename.endsWith('.docx')
		? options.filename
		: `${options.filename}.docx`;
	await downloadLetterDocx({ html: options.html, filename: name });
}

/** Reuse letter print path with CV-oriented title styling. */
export function printCvHtml(html: string, title: string): void {
	printLetterHtml(html, title);
}

/** Optional richer DOCX that preserves simple headings from CV HTML. */
export async function downloadCvDocxWithHeadings(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const parts = options.html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/h2>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<\/li>/gi, '\n')
		.replace(/<li[^>]*>/gi, '• ')
		.replace(/<h2[^>]*>/gi, '## ')
		.replace(/<[^>]+>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"');

	const lines = parts
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean);

	const doc = new Document({
		sections: [
			{
				properties: {},
				children: lines.map((text) => {
					const isHeading = text.startsWith('## ');
					const content = isHeading ? text.slice(3) : text;
					return new Paragraph({
						spacing: { after: isHeading ? 120 : 160 },
						children: [
							new TextRun({
								text: content,
								font: 'Calibri',
								size: isHeading ? 22 : 20,
								bold: isHeading,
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
	saveAs(blob, filename);
}
