import { Document, Packer, Paragraph, TextRun } from 'docx';
import { documentPrintCss, letterLengthStyle, type LetterLength } from '$lib/export/doc-chrome';
import { htmlToCvLines, htmlToLetterLines } from '$lib/export/html-lines';
import { downloadLetterPdf as downloadPdf } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';

function detectLetterLength(html: string, explicit?: LetterLength): LetterLength {
	if (explicit) return explicit;
	const m = html.match(/data-letter-length="(standard|concise|brief)"/);
	if (m?.[1] === 'concise' || m?.[1] === 'brief' || m?.[1] === 'standard') return m[1];
	if (html.includes('doc-letter--concise')) return 'concise';
	if (html.includes('doc-letter--brief')) return 'brief';
	return 'standard';
}

export async function downloadLetterDocx(options: {
	html: string;
	filename: string;
	length?: LetterLength;
}): Promise<void> {
	const length = detectLetterLength(options.html, options.length);
	const chrome = letterLengthStyle(length);
	const lines = htmlToLetterLines(options.html);
	const doc = new Document({
		sections: [
			{
				properties: {},
				children: lines.map(({ text, title, heading, bold }) => {
					const isTitle = Boolean(title);
					const isHeading = Boolean(heading) && !isTitle;
					return new Paragraph({
						spacing: {
							after: isTitle ? 120 : isHeading ? 100 : chrome.docxAfter
						},
						children: [
							new TextRun({
								text,
								font: 'Calibri',
								size: isTitle ? 28 : isHeading ? 22 : 22,
								bold: isTitle || isHeading || bold
							})
						]
					});
				})
			}
		]
	});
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
}): Promise<void> {
	await downloadPdf({
		...options,
		letterLength: detectLetterLength(options.html, options.length)
	});
}

/** Browser print dialog — fallback / preview path. */
export function printLetterHtml(html: string, title: string): void {
	const w = window.open('', '_blank', 'noopener,noreferrer,width=800,height=900');
	if (!w) return;
	w.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
${documentPrintCss()}
</style></head><body>${html}</body></html>`);
	w.document.close();
	w.focus();
	w.print();
}
