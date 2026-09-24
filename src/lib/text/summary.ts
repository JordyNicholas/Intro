/**
 * A wrapped token such as "Node.js" can be cut so the next sentence starts
 * at "js)". Rejoin that leftover onto the word it belongs to.
 */
export function repairSplitSummary(text: string): string {
	return text.replace(/(\p{L})\.\s+([a-z0-9]{1,8}\))/gu, '$1.$2');
}

/** Sentence breaks, keeping a period inside a token such as "Node.js". */
export function splitSentences(text: string): string[] {
	const dot = '\uE000';
	const masked = text.replace(/(\p{L})\.(?=[a-z0-9])/gu, `$1${dot}`);
	const parts = masked.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [];
	return parts.map((part) => part.replaceAll(dot, '.').trim()).filter(Boolean);
}
