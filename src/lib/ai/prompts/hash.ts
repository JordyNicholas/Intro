/**
 * Prompt fingerprint — synchronous, pure, no I/O and no Web Crypto.
 * FNV-1a 32-bit over UTF-16 code units, returned as lowercase hex.
 */

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * CRLF → LF, then drop trailing whitespace on every line (including the last).
 */
export function normalizePromptText(text: string): string {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) => line.trimEnd())
		.join('\n');
}

/** FNV-1a 32-bit, lowercase hex (8 digits, zero-padded). */
export function fnv1aHex(text: string): string {
	let hash = FNV_OFFSET;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, FNV_PRIME);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Fingerprint of composed system + user prompt text after line normalization.
 */
export function hashPrompt(system: string, user: string): string {
	return fnv1aHex(normalizePromptText(system) + normalizePromptText(user));
}
