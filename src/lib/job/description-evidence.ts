import { foldLower } from '$lib/text/fold';

const SECTION =
	/^(?:job description|about (?:the|this) (?:role|job)|(?:key )?responsibilities|(?:minimum |preferred )?qualifications|requirements|what (?:you(?:'ll| will) do|we(?:'re| are) looking for)|descricao da vaga|sobre a vaga|(?:principais )?responsabilidades|requisitos(?: obrigatorios| desejaveis)?|qualificacoes|o que (?:voce vai fazer|buscamos))(?:\s*[:–—-]\s*|$)/;
const NAVIGATION =
	/^(?:sign in|log in|create (?:an |your )?account|apply now|browse (?:all |open )?(?:jobs|roles)|view (?:all |open )?(?:jobs|roles)|search (?:for )?jobs|privacy policy|terms of (?:use|service)|accept (?:all )?cookies|entre na sua conta|faca login|crie sua conta|candidate-se|busque por vagas|politica de privacidade|termos de uso|aceitar cookies)\b/;
const METADATA =
	/^(?:job title|position|company|employer|location|employment type|salary|job id|cargo|empresa|localizacao|localidade|regime|salario)\s*[:–—-]|^(?:remote|remoto|full[- ]time|part[- ]time|hybrid|hibrido|on[- ]site|presencial)\b/;
const ROLE_TEXT =
	/^(?:build|design|develop|implement|maintain|manage|own|lead|operate|support|deliver|collaborate|analyze|test|construa|projete|desenvolva|implemente|mantenha|gerencie|lidere|opere|entregue|colabore|analise|teste)\s+|\b(?:you(?:'ll| will) (?:build|design|develop|implement|maintain|manage|own|lead|operate|support|deliver|collaborate|analyze|test|be responsible for)|you (?:must|should) have|experience (?:with|in)|years? of experience|we(?:'re| are) (?:hiring|seeking) .+\bto\b|voce (?:vai|ira) (?:desenvolver|construir|manter|atuar|liderar|implementar)|experiencia (?:com|em)|anos? de experiencia)\b/;

/** A successful page fetch is not evidence that a vacancy description was present. */
export function hasJobDescriptionEvidence(text: string): boolean {
	let awaitingSectionBody = false;
	for (const raw of text.split(/[\r\n|•]+/)) {
		const line = foldLower(raw)
			.replace(/^[\s*–—-]+/, '')
			.trim();
		if (!line) continue;
		if (NAVIGATION.test(line) || METADATA.test(line)) {
			awaitingSectionBody = false;
			continue;
		}
		const heading = SECTION.exec(line);
		if (heading) {
			const body = line.slice(heading[0].length);
			if (wordCount(body) >= 4) return true;
			awaitingSectionBody = !body;
			continue;
		}
		if (wordCount(line) >= 4 && (awaitingSectionBody || ROLE_TEXT.test(line))) return true;
		awaitingSectionBody = false;
	}
	return false;
}

function wordCount(text: string): number {
	return text.match(/[a-z0-9]+(?:[.+#][a-z0-9+#]+)*/g)?.length ?? 0;
}
