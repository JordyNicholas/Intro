import { foldLower } from '$lib/text/fold';

const environments = [
	['test-sandbox', /\b(?:test sandbox(?:es)?|sandbox(?:es)? de testes?)\b/g],
	['test-environment', /\b(?:test environments?|ambientes? de testes?)\b/g],
	['staging', /\b(?:staging|homologacao)\b/g],
	[
		'production',
		/\b(?:in production|production (?:environments?|clusters?|deployments?|workloads?)|em producao|ambientes? de producao)\b/g
	]
] as const;

const collaboration = [
	[
		'shared-work',
		/\b(?:co[- ]?(?:developed|authored|built|designed|desenvolv(?:i|eu|emos)|criei|criamos)|jointly (?:developed|authored|built|designed)|em parceria com)\b/g
	],
	['one-teammate', /\b(?:with (?:a|one|1) teammate|com (?:um|uma|1) colega)\b/g],
	['solo-work', /\b(?:single[- ]handedly|on my own|sozinh[oa]|sem ajuda)\b/g]
] as const;

const limitation = /\b(?:only|not|never|without|apenas|somente|nao|nunca|sem)\b/g;

const independentCount =
	/(?<![\p{L}\p{N}_.,+\-/])\d+(?:[.,]\d+)*[ \t\u00a0\u202f]+(\p{L}+(?:-\p{L}+)*)\b/giu;
const connectors = /\b(?:and|as well as|e|alem de)\b/u;
const notReferents =
	/^(?:and|or|to|through|into|from|of|per|by|in|at|with|a|as|ate|de|do|da|das|dos|e|em|ou|para|por|com)$/u;

function clauses(text: string): string[] {
	return foldLower(text)
		.trim()
		.split(/(?<=[.!?;])\s+|\r?\n+/);
}

function countBindings(text: string) {
	return clauses(text).flatMap((clause) => {
		const counts = [...clause.matchAll(independentCount)].filter(
			(match) => !notReferents.test(match[1])
		);
		// This is intentionally a literal check for coordinated count phrases.
		// A duration range with a shared unit is not two independent counts.
		if (
			new Set(counts.map((match) => match[1])).size < 2 ||
			!counts
				.slice(1)
				.some((match, i) =>
					connectors.test(clause.slice(counts[i].index + counts[i][0].length, match.index))
				)
		)
			return [];
		return [
			{
				counts: counts.map((match) => match[0].replace(/\s+/gu, ' ')),
				// The same collaboration wording in another coordinated action does not
				// preserve credit. Check its position against the ordered count phrases.
				credit: collaboration.flatMap(([tag, pattern]) =>
					[...clause.matchAll(pattern)].map((match) => [
						tag,
						counts.filter((count) => count.index < match.index).length
					])
				)
			}
		];
	});
}

function qualifiers(text: string) {
	return clauses(text).flatMap((clause) => {
		const matches = (rules: readonly (readonly [string, RegExp])[]) =>
			rules.flatMap(([name, pattern]) => [...clause.matchAll(pattern)].map(() => name));
		const env = matches(environments);
		const tags = [...env, ...matches(collaboration)];
		if (!tags.length) return [];
		// If scope is mixed within a clause, or a recognized qualifier is
		// negated/limited, don't assume that matching words preserve its meaning.
		const exact = new Set(env).size > 1 || [...clause.matchAll(limitation)].length > 0;
		return [
			exact
				? { exact: clause.replace(/[.!?;]+$/, '').trim() }
				: {
						tags,
						figures: clause.match(/\d+(?:[.,]\d+)*/g) ?? []
					}
		];
	});
}

/** A conservative retention check for known CV edit qualifiers, not semantic equivalence. */
export function preservesCvRewriteQualifiers(original: string, proposal: string): boolean {
	const counts = countBindings(original);
	return (
		JSON.stringify(qualifiers(original)) === JSON.stringify(qualifiers(proposal)) &&
		(!counts.length || JSON.stringify(counts) === JSON.stringify(countBindings(proposal)))
	);
}
