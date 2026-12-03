import { find } from 'linkifyjs';

/** Link targets come from the displayed address, including in older drafts. */
export function visibleDocumentLinks(text: string): { start: number; end: number; href: string }[] {
	const links: { start: number; end: number; href: string }[] = [];
	for (const { start, end, value, type } of find(text)) {
		// Avoid linking a suffix of a different address or scheme.
		if (start > 0 && !/[\s([{<"'“‘]/u.test(text[start - 1]!)) continue;
		if (type === 'email') {
			links.push({ start, end, href: `mailto:${encodeURIComponent(value).replace('%40', '@')}` });
		} else if (/^https?:\/\//i.test(value)) {
			try {
				const url = new URL(value);
				if (!url.username && !url.password) links.push({ start, end, href: url.href });
			} catch {
				// Leave malformed addresses as text.
			}
		}
	}
	return links;
}
