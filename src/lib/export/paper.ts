/**
 * Page size and margins the models already imply.
 * A4: Oxford, Europass, BR. US Letter: Harvard, Stanford, Yale, and other US models.
 * Letter side margins are wider than the CV so prose stays near 45–90 characters.
 */

export type PaperKind = 'a4' | 'letter';

export type PaperBox = {
	kind: PaperKind;
	width: number;
	height: number;
};

export type PaperMargins = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

const A4: PaperBox = { kind: 'a4', width: 595.28, height: 841.89 };
const LETTER: PaperBox = { kind: 'letter', width: 612, height: 792 };

const A4_TEMPLATES = new Set([
	'oxford-traditional',
	'europass',
	'br-estrategico',
	'br-formal',
	'europass-motivation'
]);

/** pt → twip (DOCX). */
export function ptToTwip(pt: number): number {
	return Math.round(pt * 20);
}

export function paperForTemplate(templateId: string | undefined | null): PaperBox {
	if (templateId && A4_TEMPLATES.has(templateId)) return A4;
	return LETTER;
}

/**
 * CV: Stanford at least one inch; every other model at least 0.75 in, equal.
 * Letter: equal left and right, wider than that model's CV.
 */
export function marginsFor(
	kind: 'cv' | 'letter',
	templateId: string | undefined | null
): PaperMargins {
	const stanford = Boolean(templateId?.startsWith('stanford'));
	if (kind === 'cv') {
		const m = stanford ? 72 : 54;
		return { top: m, right: m, bottom: m, left: m };
	}
	const side = stanford ? 90 : 72;
	return { top: 72, right: side, bottom: 72, left: side };
}

export function docxPage(kind: 'cv' | 'letter', templateId: string | undefined | null) {
	const paper = paperForTemplate(templateId);
	const margin = marginsFor(kind, templateId);
	return {
		size: {
			width: ptToTwip(paper.width),
			height: ptToTwip(paper.height)
		},
		margin: {
			top: ptToTwip(margin.top),
			right: ptToTwip(margin.right),
			bottom: ptToTwip(margin.bottom),
			left: ptToTwip(margin.left)
		}
	};
}

/** How many sheets the model treats as the normal budget. Warn past this; do not delete facts. */
export function pageBudgetForTemplate(templateId: string | undefined | null): number {
	if (!templateId || templateId === 'harvard-college' || templateId === 'blank') return 1;
	if (
		templateId === 'stanford-career' ||
		templateId === 'oxford-traditional' ||
		templateId === 'europass' ||
		templateId === 'yale-ocs' ||
		templateId === 'br-estrategico'
	) {
		return 2;
	}
	return 1;
}

export function templateIdFromHtml(html: string): string | undefined {
	const m = html.match(/data-template-id="([^"]+)"/);
	return m?.[1];
}

export function headingStyleFromHtml(
	html: string,
	fallback: 'ruled' | 'plain' | 'accent' = 'plain'
): 'ruled' | 'plain' | 'accent' {
	const m = html.match(/data-cv-heading="(ruled|plain|accent)"/);
	if (m?.[1] === 'ruled' || m?.[1] === 'plain' || m?.[1] === 'accent') return m[1];
	return fallback;
}
