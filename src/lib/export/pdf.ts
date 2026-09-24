import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { cvDensityStyle, letterLengthStyle, type CvDensity, type LetterLength } from './doc-chrome';
import { htmlToCvLines, htmlToLetterLines, type PdfLine } from './html-lines';
import {
	headingStyleFromHtml,
	marginsFor,
	paperForTemplate,
	templateIdFromHtml,
	type PaperMargins
} from './paper';
import { saveBlob } from './save-blob';

const INK = rgb(0.1, 0.14, 0.19);

export type PdfPreset = 'letter' | 'cv';
export type PdfHeadingStyle = 'ruled' | 'plain' | 'accent';

type PdfMetrics = {
	body: number;
	heading: number;
	title: number;
	lineHeight: number;
	afterHeading: number;
	afterBody: number;
};

const PRESETS: Record<PdfPreset, PdfMetrics> = {
	letter: {
		body: 11,
		heading: 12,
		title: 16,
		lineHeight: 1.45,
		afterHeading: 10,
		afterBody: 8
	},
	cv: {
		body: 10.5,
		heading: 11.5,
		title: 14,
		lineHeight: 1.35,
		afterHeading: 8,
		afterBody: 4
	}
};

function resolvePreset(
	preset: PdfPreset,
	options?: { letterLength?: LetterLength; cvDensity?: CvDensity }
): PdfMetrics {
	const base = PRESETS[preset];
	if (preset === 'letter' && options?.letterLength) {
		const m = letterLengthStyle(options.letterLength).pdf;
		return {
			...base,
			body: Math.max(10, m.body),
			title: m.title,
			lineHeight: m.lineHeight,
			afterBody: m.afterBody
		};
	}
	if (preset === 'cv' && options?.cvDensity) {
		const m = cvDensityStyle(options.cvDensity).pdf;
		return {
			...base,
			body: Math.max(10, m.body),
			title: m.title,
			lineHeight: m.lineHeight,
			afterBody: m.afterBody,
			afterHeading: m.afterHeading
		};
	}
	return base;
}

async function embedTextFonts(doc: PDFDocument): Promise<{
	regular: PDFFont;
	bold: PDFFont;
	italic: PDFFont;
	boldItalic: PDFFont;
}> {
	return {
		regular: await doc.embedFont(StandardFonts.TimesRoman),
		bold: await doc.embedFont(StandardFonts.TimesRomanBold),
		italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
		boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic)
	};
}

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

function lineSize(line: PdfLine, preset: PdfMetrics): number {
	return line.title ? preset.title : line.heading ? preset.heading : preset.body;
}

function blockHeight(
	line: PdfLine,
	preset: PdfMetrics,
	fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont; boldItalic: PDFFont },
	maxWidth: number,
	headingStyle: PdfHeadingStyle
): number {
	const size = lineSize(line, preset);
	const usedFont = pickFont(line, fonts);
	const hang = /^[•\-*]\s/.test(line.text) ? 12 : 0;
	const rightWidth = line.right ? usedFont.widthOfTextAtSize(line.right, size) + 12 : 0;
	const wrapped = wrapLine(line.text, usedFont, size, Math.max(40, maxWidth - hang - rightWidth));
	const ruleExtra = line.heading && !line.title && headingStyle !== 'plain' ? 10 : 0;
	const gapAfter = line.title || line.heading ? preset.afterHeading : preset.afterBody;
	return wrapped.length * size * preset.lineHeight + ruleExtra + gapAfter;
}

export async function buildPdfDocument(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
	letterLength?: LetterLength;
	cvDensity?: CvDensity;
	templateId?: string;
	headingStyle?: PdfHeadingStyle;
	margin?: PaperMargins;
}): Promise<{ bytes: Uint8Array }> {
	const presetName = options.preset ?? 'letter';
	const preset = resolvePreset(presetName, {
		letterLength: options.letterLength,
		cvDensity: options.cvDensity
	});
	const paper = paperForTemplate(options.templateId);
	const margin =
		options.margin ?? marginsFor(presetName === 'cv' ? 'cv' : 'letter', options.templateId);
	const headingStyle = options.headingStyle ?? 'plain';
	const doc = await PDFDocument.create();
	const fonts = await embedTextFonts(doc);
	const maxWidth = paper.width - margin.left - margin.right;
	const usable = paper.height - margin.top - margin.bottom;
	let page: PDFPage = doc.addPage([paper.width, paper.height]);
	let y = paper.height - margin.top;

	const newPage = () => {
		page = doc.addPage([paper.width, paper.height]);
		y = paper.height - margin.top;
	};

	const ensureSpace = (needed: number) => {
		if (y - needed < margin.bottom) newPage();
	};

	const lines = options.lines;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]!;
		if (line.keepWithNext) {
			let group = 0;
			let end = index;
			while (end < lines.length) {
				group += blockHeight(lines[end]!, preset, fonts, maxWidth, headingStyle);
				if (!lines[end]!.keepWithNext) break;
				end++;
			}
			if (group < usable && y - group < margin.bottom) newPage();
		}

		const size = lineSize(line, preset);
		const usedFont = pickFont(line, fonts);
		const bulletMatch = line.text.match(/^([•\-*])\s+(.*)$/);
		const hang = bulletMatch ? 12 : 0;
		const content = bulletMatch ? `${bulletMatch[1]} ${bulletMatch[2]}` : line.text;
		const rightWidth = line.right ? usedFont.widthOfTextAtSize(line.right, size) + 12 : 0;
		const wrapped = wrapLine(content, usedFont, size, Math.max(40, maxWidth - hang - rightWidth));
		const ruleExtra = line.heading && !line.title && headingStyle !== 'plain' ? 10 : 0;
		const gapAfter = line.title || line.heading ? preset.afterHeading : preset.afterBody;
		const block = wrapped.length * size * preset.lineHeight + ruleExtra + gapAfter;
		ensureSpace(block);

		for (let i = 0; i < wrapped.length; i++) {
			const segment = wrapped[i]!;
			const x = margin.left + (i === 0 ? 0 : hang);
			page.drawText(segment, {
				x,
				y: y - size,
				size,
				font: usedFont,
				color: INK
			});
			if (i === 0 && line.right) {
				const rw = usedFont.widthOfTextAtSize(line.right, size);
				page.drawText(line.right, {
					x: margin.left + maxWidth - rw,
					y: y - size,
					size,
					font: usedFont,
					color: INK
				});
			}
			y -= size * preset.lineHeight;
		}

		if (line.heading && !line.title && headingStyle !== 'plain') {
			y -= 3;
			page.drawLine({
				start: { x: margin.left, y },
				end: { x: margin.left + maxWidth, y },
				thickness: headingStyle === 'accent' ? 1.1 : 0.6,
				color: INK
			});
			y -= 5;
		}

		y -= gapAfter;
	}

	return { bytes: await doc.save() };
}

export async function buildPdfBytes(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
	letterLength?: LetterLength;
	cvDensity?: CvDensity;
	templateId?: string;
	headingStyle?: PdfHeadingStyle;
}): Promise<Uint8Array> {
	const { bytes } = await buildPdfDocument(options);
	return bytes;
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	return new Blob([copy], { type });
}

function detectLetterLength(html: string, explicit?: LetterLength): LetterLength | undefined {
	if (explicit) return explicit;
	const m = html.match(/data-letter-length="(standard|concise|brief)"/);
	if (m?.[1] === 'concise' || m?.[1] === 'brief' || m?.[1] === 'standard') return m[1];
	return undefined;
}

function detectCvDensity(html: string, explicit?: CvDensity): CvDensity | undefined {
	if (explicit) return explicit;
	const m = html.match(/data-cv-density="(compact|balanced|air)"/);
	if (m?.[1] === 'compact' || m?.[1] === 'balanced' || m?.[1] === 'air') return m[1];
	return undefined;
}

export async function downloadLetterPdf(options: {
	html: string;
	filename: string;
	letterLength?: LetterLength;
}): Promise<void> {
	const lines = htmlToLetterLines(options.html);
	const bytes = await buildPdfBytes({
		lines,
		preset: 'letter',
		letterLength: detectLetterLength(options.html, options.letterLength),
		templateId: templateIdFromHtml(options.html)
	});
	const filename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
	await saveBlob(bytesToBlob(bytes, 'application/pdf'), filename);
}

export async function downloadCvPdf(options: {
	html: string;
	filename: string;
	cvDensity?: CvDensity;
}): Promise<void> {
	const lines = htmlToCvLines(options.html);
	const bytes = await buildPdfBytes({
		lines,
		preset: 'cv',
		cvDensity: detectCvDensity(options.html, options.cvDensity),
		templateId: templateIdFromHtml(options.html),
		headingStyle: headingStyleFromHtml(options.html)
	});
	const filename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
	await saveBlob(bytesToBlob(bytes, 'application/pdf'), filename);
}
