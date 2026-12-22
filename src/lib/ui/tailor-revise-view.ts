/**
 * Tailor/revise chrome copy and confirm labels.
 * Fixtures stay in tests (`tailor-revise-view.fixtures.ts`).
 */

import { studioCopy } from '$lib/ux/studio-copy';
import { normalizeStatusCode, type GenerationViewModel } from './generation-view';

export type TailorReviseLang = 'en' | 'pt';

export type TailorConfirmKind =
	'regenerate-cv' | 'regenerate-letter' | 'change-cv' | 'change-letter';

export type TailorReviseCopy = {
	generateEyebrow: string;
	buildDrafts: string;
	generateLead: (lang: string) => string;
	dualRow: string;
	cv: string;
	coverLetter: string;
	draftReady: string;
	notGenerated: string;
	browseTemplates: string;
	generating: string;
	waitForCv: string;
	waitForLetter: string;
	generateCv: string;
	regenerateCv: string;
	generateLetter: string;
	regenerateLetter: string;
	cancel: string;
	issue: string;
	guideTitle: string;
	guideGenerate: string;
	guideRegenerate: string;
	guideCancel: string;
	guideRewrite: string;
	replaceDraft: string;
	selectModel: string;
	replaceTitleCv: string;
	replaceTitleLetter: string;
	replaceCv: string;
	replaceLetter: string;
	changeTitleCv: string;
	changeTitleLetter: string;
	changeCv: string;
	changeLetter: string;
	rewrite: string;
	clarify: string;
	shorten: string;
	rewriting: string;
	rewriteToolbar: string;
	rewriteTargetChanged: string;
	rewriteReview: string;
	rewriteBefore: string;
	rewriteAfter: string;
	rewriteApply: string;
	rewriteDismiss: string;
	rewriteApplied: string;
	rewriteDismissed: string;
	rewriteNoProposal: string;
	rewriteProposalReady: string;
	selectionLabel: string;
	selectionHint: string;
	selectionPlaceholder: string;
};

const EN: TailorReviseCopy = {
	generateEyebrow: studioCopy('en').desk.generateEyebrow,
	buildDrafts: studioCopy('en').desk.buildDrafts,
	generateLead: studioCopy('en').desk.generateLead,
	dualRow: studioCopy('en').desk.dualRow,
	cv: 'CV',
	coverLetter: studioCopy('en').desk.coverLetter,
	draftReady: studioCopy('en').desk.draftReady,
	notGenerated: studioCopy('en').desk.notGenerated,
	browseTemplates: studioCopy('en').desk.browseTemplates,
	generating: studioCopy('en').desk.generating,
	waitForCv: 'Finish or cancel CV generation before generating the letter.',
	waitForLetter: 'Finish or cancel letter generation before generating the CV.',
	generateCv: studioCopy('en').desk.generateCv,
	regenerateCv: studioCopy('en').desk.regenerateCv,
	generateLetter: studioCopy('en').desk.generateLetter,
	regenerateLetter: studioCopy('en').desk.regenerateLetter,
	cancel: studioCopy('en').cancel,
	issue: studioCopy('en').issue,
	guideTitle: 'What each action does',
	guideGenerate: 'Generate builds a new draft from your profile, approved facts, and the model.',
	guideRegenerate:
		'Regenerate replaces the current draft. You will be asked before it is overwritten.',
	guideCancel: 'Cancel stops a run that is still going. The previous draft stays as it was.',
	guideRewrite:
		'Clarify and Shorten suggest one edit to the selected passage. You review it before applying.',
	replaceDraft: 'Replace draft',
	selectModel: 'Select model',
	replaceTitleCv: 'Replace the CV draft?',
	replaceTitleLetter: 'Replace the letter draft?',
	replaceCv: studioCopy('en').desk.regenerateCvReason,
	replaceLetter: studioCopy('en').desk.regenerateLetterReason,
	changeTitleCv: 'Change the CV model?',
	changeTitleLetter: 'Change the letter model?',
	changeCv: studioCopy('en').desk.changeCv,
	changeLetter: studioCopy('en').desk.changeLetter,
	rewrite: 'Rewrite',
	clarify: 'Clarify',
	shorten: 'Shorten',
	rewriting: 'Rewriting…',
	rewriteToolbar: studioCopy('en').pickers.rewrite,
	rewriteTargetChanged: 'The draft or selection changed. Rewrite the passage again.',
	rewriteReview: 'Review rewrite',
	rewriteBefore: 'Original passage',
	rewriteAfter: 'Suggested rewrite',
	rewriteApply: 'Apply rewrite',
	rewriteDismiss: 'Dismiss rewrite',
	rewriteApplied: 'Rewrite applied.',
	rewriteDismissed: 'Rewrite dismissed.',
	rewriteNoProposal: 'The draft is unchanged. No usable rewrite was returned.',
	rewriteProposalReady: 'Rewrite ready to review. The draft is unchanged.',
	selectionLabel: 'Selected passage',
	selectionHint:
		'Select a passage with consistent formatting and choose Clarify or Shorten. Review the suggestion before applying it.',
	selectionPlaceholder: 'Select a sentence in the draft to rewrite it.'
};

const PT: TailorReviseCopy = {
	generateEyebrow: studioCopy('pt').desk.generateEyebrow,
	buildDrafts: studioCopy('pt').desk.buildDrafts,
	generateLead: studioCopy('pt').desk.generateLead,
	dualRow: studioCopy('pt').desk.dualRow,
	cv: 'CV',
	coverLetter: studioCopy('pt').desk.coverLetter,
	draftReady: studioCopy('pt').desk.draftReady,
	notGenerated: studioCopy('pt').desk.notGenerated,
	browseTemplates: studioCopy('pt').desk.browseTemplates,
	generating: studioCopy('pt').desk.generating,
	waitForCv: 'Conclua ou cancele a geração do CV antes de gerar a carta.',
	waitForLetter: 'Conclua ou cancele a geração da carta antes de gerar o CV.',
	generateCv: studioCopy('pt').desk.generateCv,
	regenerateCv: studioCopy('pt').desk.regenerateCv,
	generateLetter: studioCopy('pt').desk.generateLetter,
	regenerateLetter: studioCopy('pt').desk.regenerateLetter,
	cancel: studioCopy('pt').cancel,
	issue: studioCopy('pt').issue,
	guideTitle: 'O que cada ação faz',
	guideGenerate:
		'Gerar monta um rascunho novo a partir do perfil, dos fatos aprovados e do modelo.',
	guideRegenerate:
		'Gerar de novo substitui o rascunho atual. Pedimos confirmação antes de sobrescrever.',
	guideCancel: 'Cancelar interrompe uma geração em curso. O rascunho anterior permanece.',
	guideRewrite:
		'Esclarecer e Encurtar sugerem uma edição no trecho selecionado. Revise antes de aplicar.',
	replaceDraft: 'Substituir rascunho',
	selectModel: 'Selecionar modelo',
	replaceTitleCv: 'Substituir o rascunho do CV?',
	replaceTitleLetter: 'Substituir o rascunho da carta?',
	replaceCv: studioCopy('pt').desk.regenerateCvReason,
	replaceLetter: studioCopy('pt').desk.regenerateLetterReason,
	changeTitleCv: 'Trocar o modelo de CV?',
	changeTitleLetter: 'Trocar o modelo de carta?',
	changeCv: studioCopy('pt').desk.changeCv,
	changeLetter: studioCopy('pt').desk.changeLetter,
	rewrite: 'Reescrever',
	clarify: 'Esclarecer',
	shorten: 'Encurtar',
	rewriting: 'Reescrevendo…',
	rewriteToolbar: studioCopy('pt').pickers.rewrite,
	rewriteTargetChanged: 'O rascunho ou a seleção mudou. Reescreva o trecho novamente.',
	rewriteReview: 'Revisar reescrita',
	rewriteBefore: 'Trecho original',
	rewriteAfter: 'Reescrita sugerida',
	rewriteApply: 'Aplicar reescrita',
	rewriteDismiss: 'Descartar reescrita',
	rewriteApplied: 'Reescrita aplicada.',
	rewriteDismissed: 'Reescrita descartada.',
	rewriteNoProposal: 'O rascunho não mudou. Nenhuma reescrita pôde ser usada.',
	rewriteProposalReady: 'Reescrita pronta para revisão. O rascunho não mudou.',
	selectionLabel: 'Trecho selecionado',
	selectionHint:
		'Selecione um trecho com formatação uniforme e escolha Esclarecer ou Encurtar. Revise a sugestão antes de aplicá-la.',
	selectionPlaceholder: 'Selecione uma frase no rascunho para reescrevê-la.'
};

export function tailorReviseCopy(lang: TailorReviseLang): TailorReviseCopy {
	return lang === 'pt' ? PT : EN;
}

export function tailorConfirmCopy(
	kind: TailorConfirmKind,
	lang: TailorReviseLang
): { title: string; description: string; confirmLabel: string } {
	const copy = tailorReviseCopy(lang);
	switch (kind) {
		case 'regenerate-cv':
			return {
				title: copy.replaceTitleCv,
				description: copy.replaceCv,
				confirmLabel: copy.replaceDraft
			};
		case 'regenerate-letter':
			return {
				title: copy.replaceTitleLetter,
				description: copy.replaceLetter,
				confirmLabel: copy.replaceDraft
			};
		case 'change-cv':
			return {
				title: copy.changeTitleCv,
				description: copy.changeCv,
				confirmLabel: copy.selectModel
			};
		case 'change-letter':
			return {
				title: copy.changeTitleLetter,
				description: copy.changeLetter,
				confirmLabel: copy.selectModel
			};
	}
}

/** GenerationView already shows running / cancelled / failed — skip the duplicate action-error. */
export function generationOwnsError(view: GenerationViewModel | null | undefined): boolean {
	if (!view) return false;
	if (view.running) return true;
	return normalizeStatusCode(view.status.code) !== 'ok';
}
