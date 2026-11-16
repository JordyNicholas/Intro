/**
 * UI adapter for the E-F2a tailor envelope.
 * Types come from `$lib/cv/tailor-schema` and `$lib/ai/generation-trace`.
 * Fixtures stay in tests.
 */

import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import {
	tailorStatus,
	type GenerationStage,
	type GenerationStageStep,
	type GenerationStatus,
	type GenerationWarning,
	type GenerationWarningKind,
	type TailorClaim,
	type TailorSection
} from '$lib/cv/tailor-schema';

export type GenerationLang = 'en' | 'pt';

export type { GenerationErrorCode } from '$lib/ai/generation-trace';
export type {
	GenerationStage,
	GenerationStageStep,
	GenerationStatus,
	GenerationWarning,
	GenerationWarningKind,
	TailorClaim,
	TailorClaimSpan,
	TailorSection
} from '$lib/cv/tailor-schema';

export type GenerationViewModel = {
	sections: TailorSection[];
	status: GenerationStatus;
	stages: GenerationStage[];
	/** Client wait — not part of the E-F2a envelope. */
	running?: boolean;
	runningStep?: GenerationStageStep;
};

export type DisplayStatusCode = GenerationErrorCode | 'ok';

const ERROR_CODES: readonly GenerationErrorCode[] = [
	'timeout',
	'unauthorized',
	'model_not_found',
	'unreachable',
	'cli_workspace_trust',
	'invalid_json',
	'schema_invalid',
	'aborted',
	'rate_limited',
	'unknown'
];

export type GenerationCopy = {
	fallback: string;
	unsupportedList: string;
	unsupportedMark: string;
	coverageHeading: string;
	cancel: string;
	noticeLabel: string;
	statusLabel: string;
	stage: Record<GenerationStageStep, string>;
	stageState: Record<GenerationStage['state'] | 'running' | 'cancelled', string>;
	status: Record<DisplayStatusCode, string>;
	warning: Record<GenerationWarningKind, string>;
};

const EN: GenerationCopy = {
	fallback: 'Basic draft — AI did not rewrite this document.',
	unsupportedList: 'Unsupported by the record',
	unsupportedMark: 'This passage is not supported by the record.',
	coverageHeading: 'Requirements',
	cancel: 'Cancel',
	noticeLabel: 'Notice',
	statusLabel: 'Status',
	stage: {
		tailor_cv: 'Tailor CV',
		tailor_letter: 'Tailor letter',
		revise: 'Revise'
	},
	stageState: {
		ok: 'Done',
		fallback: 'Basic draft',
		error: 'Failed',
		running: 'In progress',
		cancelled: 'Cancelled'
	},
	status: {
		ok: 'Generated with AI.',
		rate_limited: 'Provider rate limit reached. Try again shortly.',
		timeout: 'The AI took too long. Showing the basic draft.',
		unauthorized: 'The provider rejected the key. Check the connection.',
		model_not_found: 'The selected model was not found. Check the connection.',
		unreachable: 'Could not reach the provider. Check the connection.',
		cli_workspace_trust:
			'Cursor CLI needs workspace trust. Update the CLI or accept the trust prompt in a terminal.',
		invalid_json: "The AI response wasn't usable. Showing the basic draft.",
		schema_invalid: "The AI response wasn't usable. Showing the basic draft.",
		aborted: 'Generation cancelled',
		unknown: 'Something did not go as expected in this step.'
	},
	warning: {
		unsupported_claim: 'A claim in this section is not supported by the record.',
		schema_repaired: 'The AI response was repaired to match the schema.',
		truncated: 'This section was truncated.',
		lang_mismatch: 'The generated text is not in the language you asked for.'
	}
};

const PT: GenerationCopy = {
	fallback: 'Rascunho básico — a IA não reescreveu este documento.',
	unsupportedList: 'Sem respaldo no histórico',
	unsupportedMark: 'Este trecho não tem respaldo no histórico.',
	coverageHeading: 'Requisitos',
	cancel: 'Cancelar',
	noticeLabel: 'Aviso',
	statusLabel: 'Estado',
	stage: {
		tailor_cv: 'Adaptar CV',
		tailor_letter: 'Adaptar carta',
		revise: 'Reescrever'
	},
	stageState: {
		ok: 'Concluído',
		fallback: 'Rascunho básico',
		error: 'Falhou',
		running: 'Em andamento',
		cancelled: 'Cancelada'
	},
	status: {
		ok: 'Gerado com IA.',
		rate_limited: 'Limite do provedor atingido. Tente em instantes.',
		timeout: 'A IA demorou demais. Mostramos o rascunho básico.',
		unauthorized: 'O provedor recusou a chave. Verifique a conexão.',
		model_not_found: 'O modelo escolhido não foi encontrado. Verifique a conexão.',
		unreachable: 'Não foi possível alcançar o provedor. Verifique a conexão.',
		cli_workspace_trust:
			'O Cursor CLI pede confiança na pasta. Atualize o CLI ou aceite o aviso no terminal.',
		invalid_json: 'A IA não respondeu de forma utilizável. Mostramos o rascunho básico.',
		schema_invalid: 'A IA não respondeu de forma utilizável. Mostramos o rascunho básico.',
		aborted: 'Geração cancelada',
		unknown: 'Algo não saiu como esperado nesta etapa.'
	},
	warning: {
		unsupported_claim: 'Há uma afirmação nesta seção sem respaldo no histórico.',
		schema_repaired: 'A resposta da IA foi reparada para caber no esquema.',
		truncated: 'Esta seção foi truncada.',
		lang_mismatch: 'O texto gerado não está no idioma que pediu.'
	}
};

export function generationCopy(lang: GenerationLang): GenerationCopy {
	return lang === 'pt' ? PT : EN;
}

export function isGenerationErrorCode(value: unknown): value is GenerationErrorCode {
	return typeof value === 'string' && (ERROR_CODES as readonly string[]).includes(value);
}

export function normalizeStatusCode(code: string | null | undefined): DisplayStatusCode {
	if (code == null || code === '') return 'ok';
	if (isGenerationErrorCode(code)) return code;
	return 'unknown';
}

/** Aborted is caution (neutral), not a failure tone. */
export function statusTone(code: DisplayStatusCode): 'ok' | 'caution' | 'fail' {
	if (code === 'ok') return 'ok';
	if (code === 'aborted') return 'caution';
	if (code === 'unknown') return 'fail';
	return 'caution';
}

export function statusMessage(code: string | null | undefined, lang: GenerationLang): string {
	return generationCopy(lang).status[normalizeStatusCode(code)];
}

export function warningMessage(kind: GenerationWarningKind, lang: GenerationLang): string {
	return generationCopy(lang).warning[kind];
}

export type GenerationScope = 'cv' | 'letter';

/** K6 — section index, not a slug of `section.id`, so "a b" and "a-b" cannot collide. */
export function claimKey(
	_claim: TailorClaim,
	index: number,
	sectionIndex: number,
	scope: GenerationScope = 'cv'
): string {
	return `claim-${scope}-${sectionIndex}-${index}`;
}

export function stageDisplayState(stage: GenerationStage): GenerationStage['state'] | 'cancelled' {
	return stage.errorCode === 'aborted' ? 'cancelled' : stage.state;
}

export function stageStateMessage(stage: GenerationStage, lang: GenerationLang): string {
	const copy = generationCopy(lang);
	return stage.errorCode === 'aborted' ? copy.stageState.cancelled : copy.stageState[stage.state];
}

export function unsupportedWithoutSpan(claims: readonly TailorClaim[]): TailorClaim[] {
	return claims.filter((claim) => !claim.supported && claim.span == null);
}

export function warningsForSection(
	warnings: readonly GenerationWarning[],
	sectionId: string
): GenerationWarning[] {
	return warnings.filter((warning) => warning.sectionId === sectionId);
}

export function documentWarnings(warnings: readonly GenerationWarning[]): GenerationWarning[] {
	return warnings.filter((warning) => !warning.sectionId);
}

export type MarkedPart =
	| { type: 'text'; value: string }
	| { type: 'mark'; value: string; claim: TailorClaim; index: number };

export function markUnsupportedClaims(
	content: string,
	claims: readonly TailorClaim[]
): MarkedPart[] {
	const marks = claims
		.map((claim, index) => ({ claim, index }))
		.filter(({ claim }) => {
			if (claim.supported || !claim.span) return false;
			const { start, end } = claim.span;
			return start >= 0 && end > start && end <= content.length;
		})
		.sort((a, b) => a.claim.span!.start - b.claim.span!.start);

	const parts: MarkedPart[] = [];
	let cursor = 0;
	for (const { claim, index } of marks) {
		const { start, end } = claim.span!;
		if (start < cursor) continue;
		if (start > cursor) parts.push({ type: 'text', value: content.slice(cursor, start) });
		parts.push({ type: 'mark', value: content.slice(start, end), claim, index });
		cursor = end;
	}
	if (cursor < content.length) parts.push({ type: 'text', value: content.slice(cursor) });
	return parts;
}

export function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

export function inlineMarkdown(value: string): string {
	return escapeHtml(value)
		.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
		.replace(/\n/g, '<br>');
}

export function renderSectionHtml(
	section: TailorSection,
	lang: GenerationLang,
	scope: GenerationScope = 'cv',
	sectionIndex = 0
): string {
	const copy = generationCopy(lang);
	return markUnsupportedClaims(section.content, section.claims)
		.map((part) => {
			if (part.type === 'text') return inlineMarkdown(part.value);
			const id = escapeHtml(claimKey(part.claim, part.index, sectionIndex, scope));
			return (
				`<mark class="generation-claim" tabindex="0" data-claim="${id}" ` +
				`title="${escapeHtml(copy.unsupportedMark)}" aria-describedby="${id}">` +
				`${escapeHtml(part.value)}</mark>` +
				`<span id="${id}" class="sr-only">${escapeHtml(copy.unsupportedMark)}</span>`
			);
		})
		.join('');
}

export function htmlToMarkdown(html: string): string {
	return html
		.replace(/<\/p>/gi, '\n\n')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.trim();
}

function stageStateFrom(ok: boolean, source: 'llm' | 'fallback'): GenerationStage['state'] {
	if (!ok) return 'error';
	return source === 'llm' ? 'ok' : 'fallback';
}

export function runningView(step: GenerationStageStep = 'tailor_cv'): GenerationViewModel {
	return {
		sections: [],
		status: tailorStatus({ source: 'llm', code: null }),
		stages: [],
		running: true,
		runningStep: step
	};
}

export function abortedView(step: GenerationStageStep = 'tailor_cv'): GenerationViewModel {
	return {
		sections: [],
		status: tailorStatus({ source: 'fallback', code: 'aborted' }),
		stages: [{ step, state: 'error', errorCode: 'aborted' }]
	};
}

export type GenerationOutcomeInput = {
	aborted?: boolean;
	ok?: boolean;
	via?: string;
	source?: 'llm' | 'fallback';
	code?: string | null;
	errorCode?: string | null;
	title?: string;
	html?: string;
	step?: GenerationStageStep;
	sections?: TailorSection[];
	status?: GenerationStatus;
	stages?: GenerationStage[];
};

export function viewFromOutcome(input: GenerationOutcomeInput): GenerationViewModel {
	const step = input.step ?? 'tailor_cv';
	if (input.aborted) return abortedView(step);

	if (input.sections && input.status && input.stages) {
		return {
			sections: input.sections,
			status: input.status,
			stages: input.stages
		};
	}

	const source =
		input.source ?? (input.via === 'llm' ? 'llm' : input.via ? 'fallback' : 'fallback');
	const rawCode =
		input.ok === false ? (input.errorCode ?? input.code ?? 'unknown') : input.errorCode;
	const code = rawCode == null || rawCode === '' ? null : normalizeStatusCode(String(rawCode));
	const statusCode = code === 'ok' ? null : code;
	const content = input.html ? htmlToMarkdown(input.html) : '';
	const ok = input.ok !== false && statusCode == null;

	return {
		sections: content
			? [
					{
						id: 'body',
						title: input.title ?? 'CV',
						content,
						claims: []
					}
				]
			: [],
		status: tailorStatus({
			source,
			code: statusCode
		}),
		stages: [
			{
				step,
				state: stageStateFrom(ok, source),
				...(statusCode ? { errorCode: statusCode } : {})
			}
		]
	};
}
