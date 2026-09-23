import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { cvDensityStyle, letterLengthStyle, type CvDensity, type LetterLength } from './doc-chrome';
import { htmlToCvLines, htmlToLetterLines, type PdfLine } from './html-lines';
import { saveBlob } from './save-blob';
import newsreaderRegularUrl from './fonts/Newsreader-Regular.ttf?url';
import newsreaderBoldUrl from './fonts/Newsreader-Bold.ttf?url';
import newsreaderItalicUrl from './fonts/Newsreader-Italic.ttf?url';
import newsreaderBoldItalicUrl from './fonts/Newsreader-BoldItalic.ttf?url';

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 54; // ~19mm
const INK = rgb(0.1, 0.14, 0.19);
const RULE = rgb(0.72, 0.7, 0.66);

export type PdfPreset = 'letter' | 'cv';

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

function resolvePreset(
	preset: PdfPreset,
	options?: { letterLength?: LetterLength; cvDensity?: CvDensity }
): PdfMetrics {
	const base = PRESETS[preset];
	if (preset === 'letter' && options?.letterLength) {
		const m = letterLengthStyle(options.letterLength).pdf;
		return {
			...base,
			body: m.body,
			title: m.title,
			lineHeight: m.lineHeight,
			afterBody: m.afterBody
		};
	}
	if (preset === 'cv' && options?.cvDensity) {
		const m = cvDensityStyle(options.cvDensity).pdf;
		return {
			...base,
			body: m.body,
			title: m.title,
			lineHeight: m.lineHeight,
			afterBody: m.afterBody,
			afterHeading: m.afterHeading
		};
	}
	return base;
}

async function loadFontBytes(url: string): Promise<Uint8Array> {
	// Browser / Tauri: Vite serves the ?url asset — fetch it.
	if (typeof window !== 'undefined') {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`font fetch failed: ${url}`);
		return new Uint8Array(await res.arrayBuffer());
	}

	// Node (vitest): Vite may emit `/src/...` root-relative paths.
	const { readFile } = await import('node:fs/promises');
	const { join } = await import('node:path');
	const candidates = [
		url,
		url.startsWith('/') ? join(process.cwd(), url.slice(1)) : join(process.cwd(), url)
	];
	let lastErr: unknown;
	for (const candidate of candidates) {
		try {
			return new Uint8Array(await readFile(candidate));
		} catch (err) {
			lastErr = err;
		}
	}
	throw lastErr instanceof Error ? lastErr : new Error(`font load failed: ${url}`);
}

async function embedBrandFonts(doc: PDFDocument): Promise<{
	regular: PDFFont;
	bold: PDFFont;
	italic: PDFFont;
	boldItalic: PDFFont;
	branded: boolean;
}> {
	doc.registerFontkit(fontkit);
	try {
		const [regularBytes, boldBytes, italicBytes, boldItalicBytes] = await Promise.all([
			loadFontBytes(newsreaderRegularUrl),
			loadFontBytes(newsreaderBoldUrl),
			loadFontBytes(newsreaderItalicUrl),
			loadFontBytes(newsreaderBoldItalicUrl)
		]);
		return {
			regular: await doc.embedFont(regularBytes, { subset: true }),
			bold: await doc.embedFont(boldBytes, { subset: true }),
			italic: await doc.embedFont(italicBytes, { subset: true }),
			boldItalic: await doc.embedFont(boldItalicBytes, { subset: true }),
			branded: true
		};
	} catch {
		return {
			regular: await doc.embedFont(StandardFonts.TimesRoman),
			bold: await doc.embedFont(StandardFonts.TimesRomanBold),
			italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
			boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic),
			branded: false
		};
	}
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

export async function buildPdfDocument(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
	letterLength?: LetterLength;
	cvDensity?: CvDensity;
}): Promise<{ bytes: Uint8Array; branded: boolean }> {
	const preset = resolvePreset(options.preset ?? 'letter', {
		letterLength: options.letterLength,
		cvDensity: options.cvDensity
	});
	const doc = await PDFDocument.create();
	const fonts = await embedBrandFonts(doc);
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
		const bulletMatch = line.text.match(/^([•\-\*])\s+(.*)$/);
		const hang = bulletMatch ? 12 : 0;
		const content = bulletMatch ? `${bulletMatch[1]} ${bulletMatch[2]}` : line.text;
		const wrapped = wrapLine(content, usedFont, size, maxWidth - hang);
		const ruleExtra = line.heading && !line.title ? 10 : 0;
		const gapAfter = line.title || line.heading ? preset.afterHeading : preset.afterBody;
		const blockHeight = wrapped.length * size * preset.lineHeight + ruleExtra + gapAfter;
		ensureSpace(blockHeight);

		for (let i = 0; i < wrapped.length; i++) {
			const segment = wrapped[i]!;
			const x = MARGIN + (i === 0 ? 0 : hang);
			page.drawText(segment, {
				x,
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

	return { bytes: await doc.save(), branded: fonts.branded };
}

export async function buildPdfBytes(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
	letterLength?: LetterLength;
	cvDensity?: CvDensity;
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
		letterLength: detectLetterLength(options.html, options.letterLength)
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
		cvDensity: detectCvDensity(options.html, options.cvDensity)
	});
	const filename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
	await saveBlob(bytesToBlob(bytes, 'application/pdf'), filename);
}
