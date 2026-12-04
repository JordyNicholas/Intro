/** Explicit actions available for the selected passage. Missing action means legacy Rewrite. */
export const REWRITE_ACTIONS = ['rewrite', 'clarify', 'shorten'] as const;
export type RewriteAction = (typeof REWRITE_ACTIONS)[number];

export function isRewriteAction(value: unknown): value is RewriteAction {
	return REWRITE_ACTIONS.some((action) => value === action);
}

export function fitsRewriteAction(
	action: RewriteAction,
	original: string,
	proposal: string
): boolean {
	return (
		action !== 'shorten' || Array.from(proposal.trim()).length < Array.from(original.trim()).length
	);
}

/**
 * Recognize digit-form dates, quantities, and common attached symbols. Keep order and precision;
 * do not try to infer equivalence between differently formatted values or number words.
 */
function numericAnchors(text: string): string[] {
	return Array.from(
		text.matchAll(
			/[+−-]?(?:(?:US\$|R\$|[$€£])[ \u00a0\u202f]*[+−-]?)?\d+(?:[.,]\d+)*(?:[ \u00a0\u202f]*[/–-][ \u00a0\u202f]*\d+(?:[.,]\d+)*)*(?:[ \u00a0\u202f]*%)?/gu
		),
		([anchor]) => anchor.replace(/[ \u00a0\u202f]/gu, '').replaceAll('−', '-')
	);
}

/** Scoped edits may trim wording, not substitute, drop, or reorder written figures. */
export function preservesScopedNumbers(
	action: RewriteAction,
	original: string,
	proposal: string
): boolean {
	if (action === 'rewrite') return true;
	const before = numericAnchors(original);
	const after = numericAnchors(proposal);
	return before.length === after.length && before.every((anchor, i) => anchor === after[i]);
}

/** Maximum UTF-16 length for one selected passage or rewrite suggestion. */
export const MAX_REWRITE_LENGTH = 1_200;

/** The editor applies proposals to a single text run, never across blocks. */
export function isSingleRewritePassage(text: string): boolean {
	return (
		text.length <= MAX_REWRITE_LENGTH &&
		!/[\r\n\u0085\u2028\u2029]/u.test(text) &&
		!/^(?:```|~~~)/.test(text)
	);
}
