import { foldLower } from './fold';

export type SkillAliasGroup = {
	forms: readonly string[];
	/**
	 * Common-language forms. They match only in `skills`, never in free text
	 * (summary, bullets, …). Unambiguous literals in `forms` still match anywhere.
	 */
	ambiguous?: readonly string[];
};

/**
 * Small curated skill aliases for whole-token matching (fit map + future F1).
 * Groups are symmetric. Never alias Java ↔ JavaScript.
 */
export const SKILL_ALIAS_GROUPS: readonly SkillAliasGroup[] = [
	{ forms: ['JS', 'JavaScript'] },
	{ forms: ['TS', 'TypeScript'] },
	{ forms: ['K8s', 'Kubernetes'] },
	{ forms: ['Postgres', 'PostgreSQL'] },
	{ forms: ['Node', 'Node.js', 'NodeJS'], ambiguous: ['Node'] },
	{ forms: ['Go', 'Golang'], ambiguous: ['Go'] },
	{ forms: ['R'], ambiguous: ['R'] },
	{ forms: ['C', 'C++'], ambiguous: ['C'] },
	{ forms: ['Rust'], ambiguous: ['Rust'] },
	{ forms: ['Swift'], ambiguous: ['Swift'] },
	{ forms: ['Spring', 'Spring Boot'], ambiguous: ['Spring'] }
];

const ALIAS_LOOKUP: ReadonlyMap<string, SkillAliasGroup> = (() => {
	const map = new Map<string, SkillAliasGroup>();
	for (const group of SKILL_ALIAS_GROUPS) {
		for (const form of group.forms) {
			map.set(foldLower(form), group);
		}
	}
	return map;
})();

const AMBIGUOUS_FOLDED = new Set(
	SKILL_ALIAS_GROUPS.flatMap((group) => (group.ambiguous ?? []).map((form) => foldLower(form)))
);

/** Other surface forms in the same alias group, excluding `term` itself. */
export function aliasForms(term: string): string[] {
	const group = ALIAS_LOOKUP.get(foldLower(term.trim()));
	if (!group) return [];
	const foldedTerm = foldLower(term.trim());
	return group.forms.filter((form) => foldLower(form) !== foldedTerm);
}

export function isAmbiguousAlias(form: string): boolean {
	return AMBIGUOUS_FOLDED.has(foldLower(form.trim()));
}

/** One- or two-letter alphabetic forms (`C`, `R`, `Go`, `JS`) are common-word traps. */
export function isShortSkillForm(form: string): boolean {
	return /^[a-z]{1,2}$/.test(foldLower(form.trim()));
}

/** Skills-section only: ambiguous common words and 1–2 letter names. */
export function isRestrictedSkillForm(form: string): boolean {
	return isAmbiguousAlias(form) || isShortSkillForm(form);
}
