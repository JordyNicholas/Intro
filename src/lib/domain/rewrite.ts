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

const durationUnits = [
	/^[ \t\u00a0\u202f-]*(?:ms|milliseconds?|milissegundos?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:s|secs?|seconds?|segundos?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:mins?|minutes?|minutos?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:h|hrs?|hours?|horas?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:days?|dias?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:weeks?|semanas?)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:months?|mês|meses)(?![\p{L}\p{N}_])/iu,
	/^[ \t\u00a0\u202f-]*(?:years?|anos?)(?![\p{L}\p{N}_])/iu
];

/**
 * Keep digit-form figures in order, with their duration units when present.
 * A range may share its final unit ("12 to 4 minutes"), but unit conversions
 * and differently written numbers aren't assumed to be equivalent.
 */
function numericAnchors(text: string) {
	const matches = Array.from(
		text.matchAll(
			/[+−-]?(?:(?:US\$|R\$|[$€£])[ \u00a0\u202f]*[+−-]?)?\d+(?:[.,]\d+)*(?:[ \u00a0\u202f]*[/–-][ \u00a0\u202f]*\d+(?:[.,]\d+)*)*(?:[ \u00a0\u202f]*%)?/gu
		),
		(match) => {
			const end = match.index + match[0].length;
			return {
				start: match.index,
				end,
				number: match[0].replace(/[ \u00a0\u202f]/gu, '').replaceAll('−', '-'),
				unit: durationUnits.findIndex((pattern) => pattern.test(text.slice(end)))
			};
		}
	);
	return matches.map(({ end, number, unit }, i) => {
		const next = matches[i + 1];
		const sharedUnit =
			unit === -1 && next && /^\s+(?:to|a|até|para)\s+$/iu.test(text.slice(end, next.start));
		return { number, unit: sharedUnit ? next.unit : unit };
	});
}

/** Scoped edits may trim wording, not change figures or their recognized duration units. */
export function preservesScopedNumbers(
	action: RewriteAction,
	original: string,
	proposal: string
): boolean {
	if (action === 'rewrite') return true;
	const before = numericAnchors(original);
	const after = numericAnchors(proposal);
	return (
		before.length === after.length &&
		before.every(({ number, unit }, i) => number === after[i]?.number && unit === after[i]?.unit)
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
