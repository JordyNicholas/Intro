import { ExternalHyperlink, TextRun, type ParagraphChild } from 'docx';
import { visibleDocumentLinks } from './visible-links';

export function docxTextRuns(
	text: string,
	format: { font: string; size: number; bold?: boolean; allCaps?: boolean }
): ParagraphChild[] {
	const links = visibleDocumentLinks(text);
	if (!links.length) return [new TextRun({ ...format, text })];

	const runs: ParagraphChild[] = [];
	let offset = 0;
	for (const { start, end, href } of links) {
		if (offset < start) runs.push(new TextRun({ ...format, text: text.slice(offset, start) }));
		runs.push(
			new ExternalHyperlink({
				link: href,
				children: [new TextRun({ ...format, text: text.slice(start, end), style: 'Hyperlink' })]
			})
		);
		offset = end;
	}
	if (offset < text.length) runs.push(new TextRun({ ...format, text: text.slice(offset) }));
	return runs;
}
