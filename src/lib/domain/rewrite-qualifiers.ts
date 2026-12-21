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

function qualifiers(text: string) {
	return foldLower(text)
		.trim()
		.split(/(?<=[.!?;])\s+|\r?\n+/)
		.flatMap((clause) => {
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
	return JSON.stringify(qualifiers(original)) === JSON.stringify(qualifiers(proposal));
}
