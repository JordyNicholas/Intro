import { Document, Packer, Paragraph, TextRun } from 'docx';
import { saveAs } from 'file-saver';

function htmlToParagraphs(html: string): string[] {
	const wrapped = html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"');
	return wrapped
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean);
}

export async function downloadLetterDocx(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const lines = htmlToParagraphs(options.html);
	const doc = new Document({
		sections: [
			{
				properties: {},
				children: lines.map(
					(text) =>
						new Paragraph({
							spacing: { after: 200 },
							children: [new TextRun({ text, font: 'Calibri', size: 22 })]
						})
				)
			}
		]
	});
	const blob = await Packer.toBlob(doc);
	saveAs(blob, options.filename.endsWith('.docx') ? options.filename : `${options.filename}.docx`);
}

export function printLetterHtml(html: string, title: string): void {
	const w = window.open('', '_blank', 'noopener,noreferrer,width=800,height=900');
	if (!w) return;
	w.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Georgia, 'Times New Roman', serif; font-size: 11pt; line-height: 1.45; color: #1a2330; }
  p { margin: 0 0 0.85em; }
</style></head><body>${html}</body></html>`);
	w.document.close();
	w.focus();
	w.print();
}
