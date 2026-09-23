import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { saveAs } from 'file-saver';
import { htmlToCvLines, htmlToLines } from './html-lines';

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 54; // ~19mm
const BODY_SIZE = 11;
const HEADING_SIZE = 12;
const LINE_HEIGHT = 1.45;

function wrapLine(text: string, font: { widthOfTextAtSize: (t: string, s: number) => number }, size: number, maxWidth: number): string[] {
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

export async function buildPdfBytes(options: {
	lines: { text: string; heading?: boolean }[];
}): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.TimesRoman);
	const fontBold = await doc.embedFont(StandardFonts.TimesRomanBold);
	const maxWidth = PAGE_WIDTH - MARGIN * 2;
	let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
	let y = PAGE_HEIGHT - MARGIN;

	const ensureSpace = (needed: number) => {
		if (y - needed < MARGIN) {
			page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
			y = PAGE_HEIGHT - MARGIN;
		}
	};

	for (const line of options.lines) {
		const size = line.heading ? HEADING_SIZE : BODY_SIZE;
		const usedFont = line.heading ? fontBold : font;
		const wrapped = wrapLine(line.text, usedFont, size, maxWidth);
		const blockHeight = wrapped.length * size * LINE_HEIGHT + (line.heading ? 6 : 4);
		ensureSpace(blockHeight);

		for (const segment of wrapped) {
			page.drawText(segment, {
				x: MARGIN,
				y: y - size,
				size,
				font: usedFont,
				color: rgb(0.1, 0.14, 0.19)
			});
			y -= size * LINE_HEIGHT;
		}
		y -= line.heading ? 6 : 4;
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
	const lines = htmlToLines(options.html).map((text) => ({ text }));
	const bytes = await buildPdfBytes({ lines });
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
	const bytes = await buildPdfBytes({ lines });
	const filename = options.filename.endsWith('.pdf')
		? options.filename
		: `${options.filename}.pdf`;
	saveAs(bytesToBlob(bytes, 'application/pdf'), filename);
}
