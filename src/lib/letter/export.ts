import { Document, Packer, Paragraph, TextRun } from 'docx';
import { htmlToLines } from '$lib/export/html-lines';
import { downloadLetterPdf as downloadPdf } from '$lib/export/pdf';
import { saveBlob } from '$lib/export/save-blob';

export async function downloadLetterDocx(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const lines = htmlToLines(options.html);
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
	await saveBlob(
		blob,
		options.filename.endsWith('.docx') ? options.filename : `${options.filename}.docx`
	);
}

export async function downloadLetterPdf(options: {
	html: string;
	filename: string;
}): Promise<void> {
	await downloadPdf(options);
}

/** Browser print dialog — fallback / preview path. */
export function printLetterHtml(html: string, title: string): void {
	const w = window.open('', '_blank', 'noopener,noreferrer,width=800,height=900');
	if (!w) return;
	w.document.write(`<!doctype html><html><head><title>${title}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body {
    font-family: 'Newsreader', Georgia, 'Times New Roman', serif;
    font-size: 11pt;
    line-height: 1.45;
    color: #1a2330;
    max-width: 100%;
  }
  h1, h2, h3 {
    font-family: inherit;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    font-size: 11pt;
    margin: 1em 0 0.35em;
    border-bottom: 1px solid #cfc6b6;
    padding-bottom: 0.15em;
  }
  h1 { font-size: 14pt; text-transform: none; letter-spacing: 0; border: 0; margin: 0 0 0.6em; }
  p { margin: 0 0 0.75em; }
  ul {
    margin: 0.2em 0 0.7em;
    padding-left: 1.25em;
    list-style: disc;
  }
  li { margin: 0.15em 0; line-height: 1.4; }
  strong { font-weight: 600; }
</style></head><body>${html}</body></html>`);
	w.document.close();
	w.focus();
	w.print();
}
