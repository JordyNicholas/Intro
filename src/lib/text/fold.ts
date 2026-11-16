/** ASCII-fold a token (NFD, strip combining marks). Does not lower-case. */
export function foldToken(word: string): string {
	return word.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Lower-case then ASCII-fold. Shared by JobSpec, allowlist, and the fit map. */
export function foldLower(text: string): string {
	return foldToken(text.toLowerCase());
}
