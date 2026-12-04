import type { ApplicationLang } from '$lib/domain/application';

/** Desk chrome that must hold English and Portuguese in the same controls. */
export type DeskChromeCopy = {
	continueToGenerate: string;
	approveClaim: string;
	rejectClaim: string;
	showFacts: string;
	showDraft: string;
	chooseDraft: string;
	draftSaving: string;
	draftSaved: string;
	draftSaveFailed: string;
	retryDraftSave: string;
	unsavedDraftLeave: string;
	fitJobContext: string;
	reviewHint: string;
	importProfile: string;
	noLetter: string;
	noCv: string;
	finishReview: string;
	letterFailed: string;
	cvFailed: string;
	letterUnreachable: string;
	cvUnreachable: string;
	rewriteFailed: string;
	rewriteUnreachable: string;
};

const EN: DeskChromeCopy = {
	continueToGenerate: 'Continue to generate',
	approveClaim: 'Approve this claim',
	rejectClaim: 'Reject this claim',
	showFacts: 'Show facts',
	showDraft: 'Show the draft',
	chooseDraft: 'Choose a draft',
	draftSaving: 'Saving changes…',
	draftSaved: 'Saved on this device',
	draftSaveFailed: 'Changes are not saved. Keep this page open and try again.',
	retryDraftSave: 'Retry save',
	unsavedDraftLeave: 'Your latest changes are not saved. Leaving will discard them.',
	fitJobContext: 'Job details',
	reviewHint: 'Approve or reject each claim. Generate stays closed until this review is done.',
	importProfile: 'Import a profile before generating.',
	noLetter: 'This application does not include a cover letter.',
	noCv: 'This application does not include a CV.',
	finishReview: 'Finish the fact review before generating.',
	letterFailed: 'Could not generate the letter.',
	cvFailed: 'Could not generate the CV.',
	letterUnreachable: 'Could not reach the letter service.',
	cvUnreachable: 'Could not reach the CV service.',
	rewriteFailed: 'Could not rewrite the selection.',
	rewriteUnreachable: 'Could not reach the rewrite service.'
};

const PT: DeskChromeCopy = {
	continueToGenerate: 'Continuar para gerar',
	approveClaim: 'Aprovar esta afirmação',
	rejectClaim: 'Rejeitar esta afirmação',
	showFacts: 'Mostrar os fatos',
	showDraft: 'Mostrar o rascunho',
	chooseDraft: 'Escolher um rascunho',
	draftSaving: 'Salvando alterações…',
	draftSaved: 'Salvo neste dispositivo',
	draftSaveFailed: 'As alterações não foram salvas. Mantenha esta página aberta e tente novamente.',
	retryDraftSave: 'Tentar salvar novamente',
	unsavedDraftLeave: 'As últimas alterações não foram salvas. Se você sair, vai perdê-las.',
	fitJobContext: 'Detalhes da vaga',
	reviewHint: 'Aprove ou rejeite cada afirmação. Gerar fica fechado até o fim desta revisão.',
	importProfile: 'Importe um perfil antes de gerar.',
	noLetter: 'Este pedido não inclui uma carta.',
	noCv: 'Este pedido não inclui um CV.',
	finishReview: 'Conclua a revisão dos fatos antes de gerar.',
	letterFailed: 'Não foi possível gerar a carta.',
	cvFailed: 'Não foi possível gerar o CV.',
	letterUnreachable: 'Não foi possível contactar o serviço da carta.',
	cvUnreachable: 'Não foi possível contactar o serviço do CV.',
	rewriteFailed: 'Não foi possível reescrever a seleção.',
	rewriteUnreachable: 'Não foi possível contactar o serviço de reescrita.'
};

export function deskCopy(lang: ApplicationLang): DeskChromeCopy {
	return lang === 'pt' ? PT : EN;
}

const APOLOGY = /^\s*(please|sorry|por favor|desculpe|desculpa)\b/i;

/** Keep a specific failure. Drop an apology so the alert states what failed. */
export function deskFailure(fallback: string, incoming?: string): string {
	const text = incoming?.trim();
	if (!text || APOLOGY.test(text)) return fallback;
	return text;
}
