/** Match a whole supported technology phrase; Java does not match JavaScript, nor C C++. */
export function containsCvTerm(text: string, term: string): boolean {
	const cleaned = term.trim();
	if (!cleaned) return false;
	const escaped = cleaned
		.split(/\s+/u)
		.map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('\\s+');
	return new RegExp(`(?<![\\p{L}\\p{N}_+#])${escaped}(?![\\p{L}\\p{N}_+#])`, 'iu').test(text);
}

export function skillsInText(skills: readonly string[], text: string): string[] {
	return [
		...new Map(
			skills
				.flatMap((skill) => skill.replace(/^[^:]{2,40}:\s+/, '').split(/[;,·]/u))
				.map((term) => term.trim())
				.flatMap((term) => {
					const abbreviation = term.match(/\(([A-Z][A-Z0-9]{1,11})\)$/u)?.[1];
					return abbreviation ? [term, abbreviation] : [term];
				})
				.filter((term) => term.length <= 64 && containsCvTerm(text, term))
				.map((term) => [term.toLowerCase(), term] as const)
		).values()
	];
}
