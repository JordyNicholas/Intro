/** Shared HTML → typed lines for DOCX / PDF adapters. */

export type PdfLine = {
	text: string;
	heading?: boolean;
	/** Letter/CV document title (larger than section heading). */
	title?: boolean;
	bold?: boolean;
	italic?: boolean;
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
	return html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/h1>/gi, '\n')
		.replace(/<\/h2>/gi, '\n')
		.replace(/<\/h[3-6]>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<\/li>/gi, '\n')
		.replace(/<li[^>]*>/gi, '• ')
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
	return htmlToPdfLines(html, { letterTitle: false });
}

/** Letter HTML — first prominent line becomes a title when it looks like a name/header. */
export function htmlToLetterLines(html: string): PdfLine[] {
	return htmlToPdfLines(html, { letterTitle: true });
}

export function htmlToPdfLines(
	html: string,
	options: { letterTitle?: boolean } = {}
): PdfLine[] {
	const parts = decodeEntities(stripTagsKeepMarkers(html));
	const lines = parts
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean)
		.map((raw): PdfLine => {
			if (raw.startsWith('# ')) {
				return { text: raw.slice(2).trim(), title: true, heading: true, bold: true };
			}
			if (raw.startsWith('## ')) {
				return { text: raw.slice(3).trim(), heading: true, bold: true };
			}
			const emp = parseEmphasis(raw);
			return { text: emp.text, bold: emp.bold || undefined, italic: emp.italic || undefined };
		});

	if (options.letterTitle && lines.length > 0 && !lines[0]!.title && !lines[0]!.heading) {
		const first = lines[0]!;
		// Promote a short bold lead-in (sender name) to title.
		if (first.bold && first.text.length <= 80) {
			lines[0] = { ...first, title: true, heading: true, bold: true };
		}
	}

	return lines;
}
