/** ASCII-fold a token (NFD, strip combining marks). Does not lower-case. */
export function foldToken(word: string): string {
	return word.normalize('NFD').replace(/\p{M}/gu, '');
}
