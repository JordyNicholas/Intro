/**
 * Soft one-page guidance for CV drafts.
 * Estimates PDF page count from HTML + model density — never truncates content.
 * Geometry mirrors A4 margins / rhythm in `export/pdf.ts` (approx char widths; no font embed).
 */

import { cvDensityStyle, type CvDensity } from '$lib/export/doc-chrome';
import { htmlToCvLines } from '$lib/export/html-lines';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 54;
/** Heading size used by the CV PDF preset (see `export/pdf.ts` PRESETS.cv). */
const HEADING_SIZE = 11.5;

export function estimateCvPageCount(html: string, density: CvDensity): number {
	const lines = htmlToCvLines(html);
	if (!lines.length) return 1;

	const chrome = cvDensityStyle(density).pdf;
	const maxWidth = PAGE_WIDTH - MARGIN * 2;
	let used = 0;

	for (const line of lines) {
		const size = line.title ? chrome.title : line.heading ? HEADING_SIZE : chrome.body;
		const avgChar = size * 0.48;
		const hang = /^[•\-*]\s/.test(line.text) ? 12 : 0;
		const charsPerLine = Math.max(1, Math.floor((maxWidth - hang) / avgChar));
		const wraps = Math.max(1, Math.ceil(line.text.length / charsPerLine));
		const ruleExtra = line.heading && !line.title ? 10 : 0;
		const gapAfter = line.title || line.heading ? chrome.afterHeading : chrome.afterBody;
		used += wraps * size * chrome.lineHeight + ruleExtra + gapAfter;
	}

	const usable = PAGE_HEIGHT - MARGIN * 2;
	return Math.max(1, Math.ceil(used / usable));
}

/** Null when the draft likely fits one page; otherwise a short status-note message. */
export function cvOnePageWarn(html: string | undefined | null, density: CvDensity): string | null {
	if (!html?.trim()) return null;
	if (estimateCvPageCount(html, density) <= 1) return null;
	return 'Draft may run past one page — shorten bullets or switch to a denser model.';
}
