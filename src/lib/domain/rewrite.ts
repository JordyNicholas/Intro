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
