/**
 * Prompt fingerprint — synchronous, pure, no I/O and no Web Crypto.
 * FNV-1a 32-bit over UTF-8 bytes, returned as lowercase hex.
 */

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** Separates system from user so `hash('ab','c') !== hash('a','bc')`. */
export const PROMPT_HASH_FIELD_SEP = '\u001e';

const utf8 = new TextEncoder();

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

function fnv1aHexFromBytes(bytes: Uint8Array): string {
	let hash = FNV_OFFSET;
	for (const byte of bytes) {
		hash ^= byte;
		hash = Math.imul(hash, FNV_PRIME);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/** FNV-1a 32-bit over UTF-8 bytes, lowercase hex (8 digits, zero-padded). NFC first. */
export function fnv1aHex(text: string): string {
	return fnv1aHexFromBytes(utf8.encode(text.normalize('NFC')));
}

/**
 * Pre-B1 FNV-1a over UTF-16 code units. Kept so stored JobSpec `sourceHash`
 * values can be recognized and migrated without a false stale flag.
 */
export function fnv1aHexUtf16(text: string): string {
	let hash = FNV_OFFSET;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, FNV_PRIME);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Fingerprint of composed system + user prompt text after line normalization.
 * Fields are joined with {@link PROMPT_HASH_FIELD_SEP}.
 */
export function hashPrompt(system: string, user: string): string {
	return fnv1aHex(normalizePromptText(system) + PROMPT_HASH_FIELD_SEP + normalizePromptText(user));
}
