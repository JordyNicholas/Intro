import { foldLower } from './fold';

/**
 * Small curated skill aliases for whole-token matching (fit map + future F1).
 * Groups are symmetric: any form matches the others. Never alias Java ↔ JavaScript.
 */
export const SKILL_ALIAS_GROUPS: readonly (readonly string[])[] = [
	['JS', 'JavaScript'],
	['TS', 'TypeScript'],
	['K8s', 'Kubernetes'],
	['Postgres', 'PostgreSQL'],
	['Node', 'Node.js', 'NodeJS']
];

const ALIAS_LOOKUP: ReadonlyMap<string, readonly string[]> = (() => {
	const map = new Map<string, readonly string[]>();
	for (const group of SKILL_ALIAS_GROUPS) {
		for (const form of group) {
			map.set(foldLower(form), group);
		}
	}
	return map;
})();

/** Other surface forms in the same alias group, excluding `term` itself. */
export function aliasForms(term: string): string[] {
	const group = ALIAS_LOOKUP.get(foldLower(term.trim()));
	if (!group) return [];
	const foldedTerm = foldLower(term.trim());
	return group.filter((form) => foldLower(form) !== foldedTerm);
}
