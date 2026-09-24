import { Document, Packer, Paragraph, TextRun, type FileChild } from 'docx';
import { documentPrintCss, letterLengthStyle, type LetterLength } from '$lib/export/doc-chrome';
import { htmlToLetterLines } from '$lib/export/html-lines';
import { docxPage, paperForTemplate, templateIdFromHtml } from '$lib/export/paper';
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

export function createLetterDocument(html: string, length?: LetterLength): Document {
	const resolved = detectLetterLength(html, length);
	const chrome = letterLengthStyle(resolved);
	const templateId = templateIdFromHtml(html);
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
}): Promise<void> {
	const doc = createLetterDocument(options.html, options.length);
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
	const page = paperForTemplate(templateIdFromHtml(html)).kind === 'a4' ? 'A4' : 'Letter';
	w.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
${documentPrintCss(page)}
</style></head><body>${html}</body></html>`);
	w.document.close();
	w.focus();
	w.print();
}
