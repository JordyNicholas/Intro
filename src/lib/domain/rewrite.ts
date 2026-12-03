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
