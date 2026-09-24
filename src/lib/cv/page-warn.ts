/**
 * Soft one-page guidance for CV drafts.
 * Estimates PDF page count from HTML + model density — never truncates content.
 * Geometry follows the model page size and margins in `export/paper.ts` (approx char widths).
 */

import { cvDensityStyle, type CvDensity } from '$lib/export/doc-chrome';
import { htmlToCvLines } from '$lib/export/html-lines';
import {
	marginsFor,
	pageBudgetForTemplate,
	paperForTemplate,
	templateIdFromHtml
} from '$lib/export/paper';

/** Heading size used by the CV PDF preset (see `export/pdf.ts` PRESETS.cv). */
const HEADING_SIZE = 11.5;

export function estimateCvPageCount(html: string, density: CvDensity, templateId?: string): number {
	const lines = htmlToCvLines(html);
	if (!lines.length) return 1;

	const id = templateId ?? templateIdFromHtml(html);
	const paper = paperForTemplate(id);
	const margin = marginsFor('cv', id);
	const chrome = cvDensityStyle(density).pdf;
	const maxWidth = paper.width - margin.left - margin.right;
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

	const usable = paper.height - margin.top - margin.bottom;
	return Math.max(1, Math.ceil(used / usable));
}

/** Null when the draft likely fits the model's page budget. Does not delete content. */
export function cvOnePageWarn(
	html: string | undefined | null,
	density: CvDensity,
	templateId?: string
): string | null {
	if (!html?.trim()) return null;
	const id = templateId ?? templateIdFromHtml(html);
	const budget = pageBudgetForTemplate(id);
	if (estimateCvPageCount(html, density, id) <= budget) return null;
	const sheets = budget === 1 ? 'one page' : `${budget} pages`;
	return `Draft may run past ${sheets} — shorten bullets or switch to a denser model.`;
}
