import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { saveAs } from 'file-saver';
import { htmlToCvLines, htmlToLetterLines, type PdfLine } from './html-lines';

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 54; // ~19mm
const INK = rgb(0.1, 0.14, 0.19);
const RULE = rgb(0.72, 0.7, 0.66);

export type PdfPreset = 'letter' | 'cv';

const PRESETS: Record<
	PdfPreset,
	{ body: number; heading: number; title: number; lineHeight: number; afterHeading: number; afterBody: number }
> = {
	letter: {
		body: 11,
		heading: 12,
		title: 16,
		lineHeight: 1.5,
		afterHeading: 10,
		afterBody: 6
	},
	cv: {
		body: 10.5,
		heading: 11.5,
		title: 15,
		lineHeight: 1.4,
		afterHeading: 8,
		afterBody: 4
	}
};

function wrapLine(
	text: string,
	font: { widthOfTextAtSize: (t: string, s: number) => number },
	size: number,
	maxWidth: number
): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	if (words.length === 0) return [''];
	const lines: string[] = [];
	let current = words[0]!;
	for (let i = 1; i < words.length; i++) {
		const word = words[i]!;
		const trial = `${current} ${word}`;
		if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
			current = trial;
		} else {
			lines.push(current);
			current = word;
		}
	}
	lines.push(current);
	return lines;
}

function pickFont(
	line: PdfLine,
	fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont }
): PDFFont {
	if (line.bold && line.italic) return fonts.boldItalic;
	if (line.bold || line.heading || line.title) return fonts.bold;
	if (line.italic) return fonts.italic;
	return fonts.regular;
}

export async function buildPdfBytes(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
}): Promise<Uint8Array> {
	const preset = PRESETS[options.preset ?? 'letter'];
	const doc = await PDFDocument.create();
	const fonts = {
		regular: await doc.embedFont(StandardFonts.TimesRoman),
		bold: await doc.embedFont(StandardFonts.TimesRomanBold),
		italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
		boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic)
	};
	const maxWidth = PAGE_WIDTH - MARGIN * 2;
	let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
	let y = PAGE_HEIGHT - MARGIN;

	const ensureSpace = (needed: number) => {
		if (y - needed < MARGIN) {
			page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
			y = PAGE_HEIGHT - MARGIN;
		}
	};

	for (const line of options.lines) {
		const size = line.title ? preset.title : line.heading ? preset.heading : preset.body;
		const usedFont = pickFont(line, fonts);
		const wrapped = wrapLine(line.text, usedFont, size, maxWidth);
		const ruleExtra = line.heading && !line.title ? 10 : 0;
		const gapAfter = line.title || line.heading ? preset.afterHeading : preset.afterBody;
		const blockHeight = wrapped.length * size * preset.lineHeight + ruleExtra + gapAfter;
		ensureSpace(blockHeight);

		for (const segment of wrapped) {
			page.drawText(segment, {
				x: MARGIN,
				y: y - size,
				size,
				font: usedFont,
				color: INK
			});
			y -= size * preset.lineHeight;
		}

		if (line.heading && !line.title) {
			y -= 3;
			page.drawLine({
				start: { x: MARGIN, y },
				end: { x: MARGIN + Math.min(maxWidth, 160), y },
				thickness: 0.6,
				color: RULE
			});
			y -= 5;
		}

		y -= gapAfter;
	}

	return doc.save();
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	return new Blob([copy], { type });
}

export async function downloadLetterPdf(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const lines = htmlToLetterLines(options.html);
	const bytes = await buildPdfBytes({ lines, preset: 'letter' });
	const filename = options.filename.endsWith('.pdf')
		? options.filename
		: `${options.filename}.pdf`;
	saveAs(bytesToBlob(bytes, 'application/pdf'), filename);
}

export async function downloadCvPdf(options: {
	html: string;
	filename: string;
}): Promise<void> {
	const lines = htmlToCvLines(options.html);
	const bytes = await buildPdfBytes({ lines, preset: 'cv' });
	const filename = options.filename.endsWith('.pdf')
		? options.filename
		: `${options.filename}.pdf`;
	saveAs(bytesToBlob(bytes, 'application/pdf'), filename);
}
