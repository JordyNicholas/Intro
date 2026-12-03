/** Shared HTML → typed lines for DOCX / PDF adapters. */

import { repairSplitSummary } from '$lib/text/summary';

const LIST_ITEM_MARKER = '@@LIST_ITEM@@';
// Keep explicit breaks inside a letter paragraph distinct from paragraph boundaries.
const LETTER_LINE_BREAK = '\u000b';

export type PdfLine = {
	text: string;
	heading?: boolean;
	/** Letter/CV document title (larger than section heading). */
	title?: boolean;
	bold?: boolean;
	italic?: boolean;
	/** The bullet came from an HTML list item. */
	listItem?: true;
	/** Date (or other meta) drawn on the same line, at the right margin. */
	right?: string;
	/** Keep this line with the next at a page break. */
	keepWithNext?: boolean;
	/** The next line is part of the same letter paragraph. */
	lineBreakAfter?: true;
};

function decodeEntities(s: string): string {
	return s
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ');
}

function stripTagsKeepMarkers(html: string): string {
	// The heading itself supplies emphasis. Remove formatting tags here
	// rather than stripping asterisks from the user's actual heading text.
	const withoutHeadingEmphasis = html.replace(/<h([12])\b[^>]*>[\s\S]*?<\/h\1>/gi, (heading) =>
		heading.replace(/<\/?(?:strong|b|em|i)\b[^>]*>/gi, '')
	);
	return withoutHeadingEmphasis
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/h1>/gi, '\n')
		.replace(/<\/h2>/gi, '\n')
		.replace(/<\/h[3-6]>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<\/li>/gi, '\n')
		.replace(/<li\b[^>]*>(?:\s*<p\b[^>]*>)?\s*/gi, `\n${LIST_ITEM_MARKER}`)
		.replace(/<h1[^>]*>/gi, '# ')
		.replace(/<h2[^>]*>/gi, '## ')
		.replace(/<(strong|b)(\s[^>]*)?>/gi, '**')
		.replace(/<\/(strong|b)>/gi, '**')
		.replace(/<(em|i)(\s[^>]*)?>/gi, '_')
		.replace(/<\/(em|i)>/gi, '_')
		.replace(/<[^>]+>/g, '');
}

/** Detect outer emphasis markers on a whole line (not mid-word spans). */
function parseEmphasis(raw: string): Pick<PdfLine, 'text' | 'bold' | 'italic'> {
	let text = raw.trim();
	let bold = false;
	let italic = false;
	if (/^\*\*[\s\S]+\*\*$/.test(text)) {
		bold = true;
		text = text.slice(2, -2).trim();
	}
	if (/^_[\s\S]+_$/.test(text) && !text.includes('__')) {
		italic = true;
		text = text.slice(1, -1).trim();
	}
	return { text, bold, italic };
}

export function htmlToLines(html: string): string[] {
	return htmlToPdfLines(html, { letterTitle: false }).map((l) => l.text);
}

/** CV HTML with heading / emphasis markers preserved for richer export. */
export function htmlToCvLines(html: string): PdfLine[] {
	const lines = htmlToPdfLines(html, { letterTitle: false });
	return lines.map((line, index) => {
		const next = lines[index + 1];
		return line.heading && !line.title && next && !next.heading
			? { ...line, keepWithNext: true }
			: line;
	});
}

/** Letter HTML — first prominent line becomes a title when it looks like a name/header. */
export function htmlToLetterLines(html: string): PdfLine[] {
	return htmlToPdfLines(html, { letterTitle: true });
}

function lineFromRaw(raw: string): PdfLine {
	const listItem = raw.startsWith(LIST_ITEM_MARKER);
	const line = listItem ? `• ${raw.slice(LIST_ITEM_MARKER.length)}` : raw;
	const tab = line.indexOf('\t');
	const leftRaw = tab >= 0 ? line.slice(0, tab).trim() : line;
	const right = tab >= 0 ? line.slice(tab + 1).trim() : '';
	if (leftRaw.startsWith('# ')) {
		return { text: leftRaw.slice(2).trim(), title: true, heading: true, bold: true };
	}
	if (leftRaw.startsWith('## ')) {
		return { text: leftRaw.slice(3).trim(), heading: true, bold: true };
	}
	const emp = parseEmphasis(leftRaw);
	return {
		text: repairSplitSummary(emp.text.replace(/\*\*([^*]+)\*\*/g, '$1')),
		bold: emp.bold || (right ? true : undefined),
		italic: emp.italic || undefined,
		right: right || undefined,
		listItem: listItem ? true : undefined
	};
}

export function htmlToPdfLines(html: string, options: { letterTitle?: boolean } = {}): PdfLine[] {
	const withLetterBreaks = options.letterTitle
		? html.replace(/<p\b[^>]*>[\s\S]*?<\/p>/gi, (paragraph) =>
				paragraph.replace(/[\r\n]+/g, ' ').replace(/<br\s*\/?>/gi, LETTER_LINE_BREAK)
			)
		: html;
	const marked = withLetterBreaks
		.replace(/<div[^>]*class="[^"]*doc-role[^"]*"[^>]*>/gi, '\n@@ROLE@@\n')
		.replace(/<span[^>]*class="[^"]*doc-dates[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '\t$1')
		.replace(/<\/div>/gi, '\n@@/ROLE@@\n');
	const parts = decodeEntities(stripTagsKeepMarkers(marked));
	const rawLines = parts
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean);

	const lines: PdfLine[] = [];
	let roleBuf: PdfLine[] = [];
	const flushRole = () => {
		if (!roleBuf.length) return;
		for (let i = 0; i < roleBuf.length; i++) {
			roleBuf[i] = { ...roleBuf[i]!, keepWithNext: i < roleBuf.length - 1 };
		}
		lines.push(...roleBuf);
		roleBuf = [];
	};

	let inRole = false;
	for (const raw of rawLines) {
		if (raw === '@@ROLE@@') {
			flushRole();
			inRole = true;
			continue;
		}
		if (raw === '@@/ROLE@@') {
			flushRole();
			inRole = false;
			continue;
		}
		const segments = options.letterTitle ? raw.split(LETTER_LINE_BREAK) : [raw];
		for (const [index, segment] of segments.entries()) {
			const line = lineFromRaw(segment);
			if (index < segments.length - 1) {
				line.lineBreakAfter = true;
				line.keepWithNext = true;
			}
			if (!line.text && !line.right && !line.lineBreakAfter) continue;
			if (inRole) roleBuf.push(line);
			else lines.push(line);
		}
	}
	flushRole();

	if (options.letterTitle && lines.length > 0 && !lines[0]!.title && !lines[0]!.heading) {
		const first = lines[0]!;
		if (first.bold && first.text.length <= 80) {
			lines[0] = { ...first, title: true, heading: true, bold: true };
		}
	}

	return lines;
}
