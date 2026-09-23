/** Shared HTML → plain text lines for DOCX / PDF adapters. */

export function htmlToLines(html: string): string[] {
	const wrapped = html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/h[1-6]>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<\/li>/gi, '\n')
		.replace(/<li[^>]*>/gi, '• ')
		.replace(/<h[1-6][^>]*>/gi, '')
		.replace(/<[^>]+>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ');
	return wrapped
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean);
}

/** CV HTML with heading markers preserved for richer export. */
export function htmlToCvLines(html: string): { text: string; heading: boolean }[] {
	const parts = html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/h2>/gi, '\n')
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<\/li>/gi, '\n')
		.replace(/<li[^>]*>/gi, '• ')
		.replace(/<h2[^>]*>/gi, '## ')
		.replace(/<[^>]+>/g, '')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ');

	return parts
		.split(/\n+/)
		.map((l) => l.trim())
		.filter(Boolean)
		.map((text) => {
			const heading = text.startsWith('## ');
			return { text: heading ? text.slice(3) : text, heading };
		});
}
