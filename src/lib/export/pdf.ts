import type { CvDraftLayout, LetterDraftLayout } from '$lib/domain/draft-layout';
import { cvDensityFromHtml, letterLengthFromHtml } from './draft-layout';
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFRef } from 'pdf-lib';
import {
	BULLET_HANGING_INDENT_PT,
	cvDensityStyle,
	letterLengthStyle,
	type CvDensity,
	type LetterLength
} from './doc-chrome';
import { htmlToCvLines, htmlToLetterLines, type PdfLine } from './html-lines';
import {
	headingStyleFromHtml,
	marginsFor,
	paperForTemplate,
	templateIdFromHtml,
	type PaperMargins
} from './paper';
import { saveBlob } from './save-blob';
import { enforceCvPageLimit } from '$lib/cv/length';
import { visibleDocumentLinks } from './visible-links';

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
		const m = letterLengthStyle(options.letterLength).typography;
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
	let current = '';
	for (const word of words) {
		const trial = current ? `${current} ${word}` : word;
		if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
			current = trial;
			continue;
		}
		if (current) lines.push(current);
		if (font.widthOfTextAtSize(word, size) <= maxWidth) {
			current = word;
			continue;
		}

		// A URL or other unbroken token can exceed the entire text width.
		// Break it at character boundaries without adding hyphens or other text.
		current = '';
		for (const character of word) {
			const chunk = current + character;
			if (current && font.widthOfTextAtSize(chunk, size) > maxWidth) {
				lines.push(current);
				current = character;
			} else {
				current = chunk;
			}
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

function lineGapAfter(line: PdfLine, preset: PdfMetrics): number {
	if (line.lineBreakAfter) return 0;
	return line.title || line.heading ? preset.afterHeading : preset.afterBody;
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
	const hang = /^[•\-*]\s/.test(line.text) ? BULLET_HANGING_INDENT_PT : 0;
	const rightWidth = line.right ? usedFont.widthOfTextAtSize(line.right, size) + 12 : 0;
	const wrapped = wrapLine(line.text, usedFont, size, Math.max(40, maxWidth - hang - rightWidth));
	const ruleExtra = line.heading && !line.title && headingStyle !== 'plain' ? 10 : 0;
	const gapAfter = lineGapAfter(line, preset);
	return wrapped.length * size * preset.lineHeight + ruleExtra + gapAfter;
}

export type PaperText = {
	x: number;
	baseline: number;
	top: number;
	size: number;
	text: string;
	bold: boolean;
	italic: boolean;
};

export type PaperRule = {
	x: number;
	y: number;
	top: number;
	width: number;
	thickness: number;
};

type PaperLink = {
	href: string;
	rect: [left: number, bottom: number, right: number, top: number];
};

/** One painted sheet. The preview and the PDF both draw this. */
export type PaperPaint = {
	pageWidth: number;
	pageHeight: number;
	pages: { texts: PaperText[]; rules: PaperRule[]; links: PaperLink[] }[];
};

export async function layoutPdfLines(options: {
	lines: PdfLine[];
	preset?: PdfPreset;
	letterLength?: LetterLength;
	cvDensity?: CvDensity;
	templateId?: string;
	headingStyle?: PdfHeadingStyle;
	margin?: PaperMargins;
}): Promise<PaperPaint> {
	const presetName = options.preset ?? 'letter';
	const preset = resolvePreset(presetName, {
		letterLength: options.letterLength,
		cvDensity: options.cvDensity
	});
	const paper = paperForTemplate(options.templateId);
	const margin =
		options.margin ?? marginsFor(presetName === 'cv' ? 'cv' : 'letter', options.templateId);
	const headingStyle = options.headingStyle ?? 'plain';
	const measureDoc = await PDFDocument.create();
	const fonts = await embedTextFonts(measureDoc);
	const maxWidth = paper.width - margin.left - margin.right;
	const usable = paper.height - margin.top - margin.bottom;
	const sheets: PaperPaint['pages'] = [{ texts: [], rules: [], links: [] }];
	let y = paper.height - margin.top;

	const newPage = () => {
		sheets.push({ texts: [], rules: [], links: [] });
		y = paper.height - margin.top;
	};

	const ensureSpace = (needed: number) => {
		if (y - needed < margin.bottom) newPage();
	};

	const placeText = (text: string, x: number, baseline: number, size: number, line: PdfLine) => {
		if (!text) return;
		sheets[sheets.length - 1]!.texts.push({
			x,
			baseline,
			top: paper.height - baseline - size,
			size,
			text,
			bold: Boolean(line.bold || line.heading || line.title),
			italic: Boolean(line.italic) && !line.bold && !line.heading && !line.title
		});
	};

	const lines = options.lines;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]!;
		if (line.keepWithNext && !lines[index - 1]?.lineBreakAfter) {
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
		const hang = bulletMatch ? BULLET_HANGING_INDENT_PT : 0;
		const content = line.text.trim().replace(/\s+/g, ' ');
		const rightWidth = line.right ? usedFont.widthOfTextAtSize(line.right, size) + 12 : 0;
		const wrapped = wrapLine(content, usedFont, size, Math.max(40, maxWidth - hang - rightWidth));
		const ruleExtra = line.heading && !line.title && headingStyle !== 'plain' ? 10 : 0;
		const gapAfter = lineGapAfter(line, preset);
		const lineHeight = size * preset.lineHeight;
		const block = wrapped.length * lineHeight + ruleExtra + gapAfter;
		if (block <= usable) ensureSpace(block);

		const links = visibleDocumentLinks(content);
		let offset = 0;
		let linkIndex = 0;
		for (let i = 0; i < wrapped.length; i++) {
			if (block > usable) {
				const endGap = i === wrapped.length - 1 ? ruleExtra + gapAfter : 0;
				ensureSpace(lineHeight + endGap);
			}
			const segment = wrapped[i]!;
			const x = margin.left + (i === 0 ? 0 : hang);
			const baseline = y - size;
			placeText(segment, x, baseline, size, line);
			const end = offset + segment.length;
			while (linkIndex < links.length && links[linkIndex]!.start < end) {
				const link = links[linkIndex]!;
				const from = Math.max(0, link.start - offset);
				const to = Math.min(segment.length, link.end - offset);
				const left = x + usedFont.widthOfTextAtSize(segment.slice(0, from), size);
				const right = x + usedFont.widthOfTextAtSize(segment.slice(0, to), size);
				const top = baseline + usedFont.heightAtSize(size, { descender: false });
				sheets.at(-1)!.links.push({
					href: link.href,
					rect: [left, top - usedFont.heightAtSize(size), right, top]
				});
				if (link.end > end) break;
				linkIndex++;
			}
			// A wrapping space is omitted between text runs. Long URLs split without a space.
			offset = content[end] === ' ' ? end + 1 : end;
			if (i === 0 && line.right) {
				const rw = usedFont.widthOfTextAtSize(line.right, size);
				placeText(line.right, margin.left + maxWidth - rw, y - size, size, line);
			}
			y -= lineHeight;
		}

		if (line.heading && !line.title && headingStyle !== 'plain') {
			y -= 3;
			const thickness = headingStyle === 'accent' ? 1.1 : 0.6;
			sheets[sheets.length - 1]!.rules.push({
				x: margin.left,
				y,
				top: paper.height - y,
				width: maxWidth,
				thickness
			});
			y -= 5;
		}

		y -= gapAfter;
	}

	return { pageWidth: paper.width, pageHeight: paper.height, pages: sheets };
}

async function drawPaint(paint: PaperPaint): Promise<Uint8Array> {
	const doc = await PDFDocument.create();
	const fonts = await embedTextFonts(doc);
	const pages = paint.pages.map(() => doc.addPage([paint.pageWidth, paint.pageHeight]));
	const actions = new Map<string, PDFRef>();
	for (let i = 0; i < paint.pages.length; i++) {
		const page = pages[i]!;
		const sheet = paint.pages[i]!;
		for (const text of sheet.texts) {
			const font =
				text.bold && text.italic
					? fonts.boldItalic
					: text.bold
						? fonts.bold
						: text.italic
							? fonts.italic
							: fonts.regular;
			page.drawText(text.text, {
				x: text.x,
				y: text.baseline,
				size: text.size,
				font,
				color: INK
			});
		}
		for (const rule of sheet.rules) {
			page.drawLine({
				start: { x: rule.x, y: rule.y },
				end: { x: rule.x + rule.width, y: rule.y },
				thickness: rule.thickness,
				color: INK
			});
		}
		for (const { href, rect } of sheet.links) {
			let action = actions.get(href);
			if (!action) {
				// PDF literal strings escape parentheses and backslashes in URI values.
				const uri = PDFString.of(href.replace(/[()\\]/g, '\\$&'));
				action = doc.context.register(doc.context.obj({ S: 'URI', URI: uri }));
				actions.set(href, action);
			}
			const annotation = doc.context.obj({
				Type: 'Annot',
				Subtype: 'Link',
				Rect: rect,
				Border: [0, 0, 0],
				A: action
			});
			page.node.addAnnot(doc.context.register(annotation));
		}
	}
	return doc.save();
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
	const paint = await layoutPdfLines(options);
	return { bytes: await drawPaint(paint) };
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

export async function downloadLetterPdf(options: {
	html: string;
	filename: string;
	letterLength?: LetterLength;
	layout?: LetterDraftLayout;
}): Promise<void> {
	const paint = await layoutLetterHtml(options.html, options.letterLength, options.layout);
	const filename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
	await saveBlob(bytesToBlob(await drawPaint(paint), 'application/pdf'), filename);
}

export async function downloadCvPdf(options: {
	html: string;
	filename: string;
	cvDensity?: CvDensity;
	layout?: CvDraftLayout;
}): Promise<void> {
	const paint = await layoutCvHtml(options.html, options.cvDensity, options.layout);
	enforceCvPageLimit(paint.pages.length);
	const filename = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
	await saveBlob(bytesToBlob(await drawPaint(paint), 'application/pdf'), filename);
}

export async function layoutCvHtml(
	html: string,
	cvDensity?: CvDensity,
	layout?: CvDraftLayout
): Promise<PaperPaint> {
	return layoutPdfLines({
		lines: htmlToCvLines(html),
		preset: 'cv',
		cvDensity: layout?.density ?? cvDensity ?? cvDensityFromHtml(html),
		templateId: layout?.templateId ?? templateIdFromHtml(html),
		headingStyle: layout?.headingStyle ?? headingStyleFromHtml(html)
	});
}

export async function layoutLetterHtml(
	html: string,
	letterLength?: LetterLength,
	layout?: LetterDraftLayout
): Promise<PaperPaint> {
	return layoutPdfLines({
		lines: htmlToLetterLines(html),
		preset: 'letter',
		letterLength: layout?.length ?? letterLength ?? letterLengthFromHtml(html),
		templateId: layout?.templateId ?? templateIdFromHtml(html)
	});
}

function escapePaintText(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Same coordinates the PDF draws, as a printable sheet. */
export function paintToHtml(paint: PaperPaint): string {
	return paint.pages
		.map((sheet) => {
			const texts = sheet.texts
				.map((text) => {
					const weight = text.bold ? '700' : '400';
					const style = text.italic ? 'italic' : 'normal';
					return `<span style="position:absolute;left:${text.x}pt;top:${text.top}pt;font-size:${text.size}pt;line-height:${text.size}pt;font-weight:${weight};font-style:${style};font-family:'Times New Roman',Times,'Liberation Serif',serif;color:#111;white-space:pre">${escapePaintText(text.text)}</span>`;
				})
				.join('');
			const rules = sheet.rules
				.map(
					(rule) =>
						`<span style="position:absolute;left:${rule.x}pt;top:${rule.top}pt;width:${rule.width}pt;height:${rule.thickness}pt;background:#111"></span>`
				)
				.join('');
			return `<article style="position:relative;width:${paint.pageWidth}pt;height:${paint.pageHeight}pt;background:#fff;overflow:hidden">${texts}${rules}</article>`;
		})
		.join('');
}

/** Printable document using the same coordinates as the PDF. */
export function printShellHtml(paint: PaperPaint, title: string): string {
	const pageName = paint.pageWidth > 600 ? 'letter' : 'A4';
	const safeTitle = title.replace(/[<>&"]/g, '');
	return `<!doctype html><html><head><title>${safeTitle}</title><style>
    @page { size: ${pageName}; margin: 0; }
    html, body { margin: 0; background: #fff; }
    article:not(:last-child) { page-break-after: always; }
  </style></head><body>${paintToHtml(paint)}</body></html>`;
}

/**
 * Open the browser print dialog on the same sheet the PDF uses.
 * `noopener` returns a window the opener cannot write, so the popup stays about:blank.
 */
export async function printLaidOutHtml(
	options: { html: string; title: string } & (
		{ kind: 'cv'; layout?: CvDraftLayout } | { kind: 'letter'; layout?: LetterDraftLayout }
	)
): Promise<void> {
	if (typeof window === 'undefined') return;
	const w = window.open('', '_blank', 'width=900,height=1100');
	if (!w) return;
	let printed = false;
	const print = () => {
		if (printed) return;
		printed = true;
		w.focus();
		w.print();
	};
	try {
		const paint =
			options.kind === 'cv'
				? await layoutCvHtml(options.html, undefined, options.layout)
				: await layoutLetterHtml(options.html, undefined, options.layout);
		if (options.kind === 'cv') enforceCvPageLimit(paint.pages.length);
		w.document.open();
		w.document.write(printShellHtml(paint, options.title));
		w.document.close();
		w.addEventListener('load', print, { once: true });
		setTimeout(print, 50);
		w.opener = null;
	} catch (error) {
		w.close();
		if (options.kind === 'cv') throw error;
	}
}
