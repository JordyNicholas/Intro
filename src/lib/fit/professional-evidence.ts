import { foldLower } from '$lib/text/fold';

// Keep this guard scoped to requests for operational responsibility, rather
// than treating every mention of a technology as a professional claim.
const OPERATION_REQUEST =
	/\b(?:own|ownership|administer|administration|manage|management|maintain|maintenance|operate|operation|operational responsibility|professional experience|responsavel|responsabilidade|administrar|administracao|gerenciar|gerenciamento|manter|manutencao|operar|operacao|experiencia profissional)\b/;
const OPERATION_OBJECT =
	/\b(?:kubernetes|clusters?|deployments?|implantacao|pipelines?|infrastructure|infraestrutura|environments?|ambientes?)\b/;
const PRODUCTION_CONTEXT = /\b(?:production|producao)\b/;
const LEARNING_CONTEXT =
	/\b(?:tutorials?|courses?|coursework|training|certifications?|exercises?|simulations?|cursos?|treinamentos?|certificacoes|certificacao|aulas?|exercicios?|simulacoes|simulacao)\b/;
const LEARNER_OPENING =
	/^(?:(?:i|eu)\s+)?(?:completed|followed|attended|took|watched|studied|learned|practiced|worked through|conclui|concluiu|completei|completou|segui|seguiu|fiz|fez|estudei|estudou|aprendi|aprendeu|pratiquei|praticou|assisti|assistiu|participei de|participou de)\b/;
const OBSERVER_OPENING =
	/^(?:(?:i|eu)\s+)?(?:(?:only|merely|just|apenas|somente)\s+)?(?:observed|watched|shadowed|sat in on|observei|observou|assisti a[os]?|assistiu a[os]?)\b/;
const NON_OWNERSHIP_OPENING =
	/^(?:(?:i|eu)\s+)?(?:did not (?:own|administer|manage|maintain|operate)|didn['’]t (?:own|administer|manage|maintain|operate)|(?:was|were) not responsible|not responsible|no ownership of|never (?:owned|administered|managed|maintained|operated)|nao (?:(?:fui|foi|era) )?responsavel|nao (?:administrei|administrou|gerenciei|gerenciou|operei|operou)|sem responsabilidade)\b/;
// An active verb in a named learner setting is still not proof of operational
// responsibility. Do not match e.g. "trained the team" or "training platform".
const LEARNER_SETTING =
	/\b(?:in|during|as part of|as|em|durante|como parte de|no|na)\s+(?:(?:a|an|the|um|uma|o|a)\s+)?(?:(?:local|online|practice|hands-on|pratico|pratica|didatico|didatica|sandbox|simulado|simulada)\s+)?(?:tutorial|training lab|training exercise|lab exercise|coursework|course|simulation|curso|laboratorio de treinamento|laboratorio didatico|exercicio|simulacao)\b/;

export function operationalResponsibilityRequested(term: string): boolean {
	return (
		(OPERATION_REQUEST.test(term) || PRODUCTION_CONTEXT.test(term)) &&
		OPERATION_OBJECT.test(term) &&
		!LEARNING_CONTEXT.test(term)
	);
}

function normalizedClause(text: string) {
	return foldLower(text)
		.trim()
		.replace(/^[-•*·–—]\s*/, '');
}

export function nonOperationalClause(text: string): boolean {
	const clause = normalizedClause(text);
	return (
		OBSERVER_OPENING.test(clause) ||
		NON_OWNERSHIP_OPENING.test(clause) ||
		(LEARNER_OPENING.test(clause) && LEARNING_CONTEXT.test(clause)) ||
		LEARNER_SETTING.test(clause)
	);
}

// Split only when a comma/conjunction introduces a separate action after an
// explicitly non-operational clause, or introduces a learner/observer/denial clause after a real action.
// Keep related affirmative conjunctions ("built and maintained") untouched.
const INDEPENDENT_ACTION =
	/(?:,\s*(?:(?:and(?: then)?|then|e(?: depois| ent[aã]o)?|depois)\s+)?|\b(?:and(?: then)?|e(?: depois| ent[aã]o)?)\s+)(?=(?:(?:I|eu)\s+)?(?:own|owned|administer|administered|manage|managed|maintain|maintained|operate|operated|built|implemented|deployed|resolved|completed|attended|followed|observed|watched|shadowed|did not|didn['’]t|was not|not responsible|no ownership|never|assumi|administrei|administro|gerenciei|operei|implementei|realizei|resolvi|desenvolvi|conclu[ií]|completei|observei|assisti|n[aã]o|sem responsabilidade)(?=\s|[.,;!?]|$))/gi;

export function* operationalClauses(text: string, offset: number) {
	let start = 0;
	const matches = [...text.matchAll(INDEPENDENT_ACTION)];
	for (const [index, match] of matches.entries()) {
		const before = text.slice(start, match.index);
		const next = match.index + match[0].length;
		if (
			nonOperationalClause(before) ||
			nonOperationalClause(text.slice(next, matches[index + 1]?.index ?? text.length))
		) {
			yield { text: before, start: offset + start };
			start = next;
		}
	}
	yield { text: text.slice(start), start: offset + start };
}
