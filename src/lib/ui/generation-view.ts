/**
 * Local E-F2a view adapter. The Eng backend/contract is not in this repo yet;
 * types, copy, and fixtures live here so the desk can render the result screen.
 */

export type GenerationLang = 'en' | 'pt';

export type ClaimSpan = { start: number; end: number };

export type GenerationClaim = {
	id: string;
	text: string;
	supported: boolean;
	span: ClaimSpan | null;
};

export type GenerationWarningCode = 'unsupported_claim' | 'schema_repaired' | 'truncated';

export type GenerationWarning = {
	code: GenerationWarningCode;
	sectionId?: string;
};

export const GENERATION_STATUS_CODES = [
	'ok',
	'rate_limited',
	'timeout',
	'unauthorized',
	'schema_invalid',
	'aborted',
	'unknown'
] as const;

export type GenerationStatusCode = (typeof GENERATION_STATUS_CODES)[number];

export type GenerationSection = {
	id: string;
	title: string;
	markdown: string;
	claims: GenerationClaim[];
};

export type GenerationStageId = 'tailor_cv';
export type GenerationStageState = 'pending' | 'running' | 'done' | 'failed';

export type GenerationStage = {
	id: GenerationStageId;
	state: GenerationStageState;
};

export type GenerationViewModel = {
	status: {
		source: 'llm' | 'fallback';
		code: string;
	};
	warnings: GenerationWarning[];
	sections: GenerationSection[];
	stages: GenerationStage[];
};

export type GenerationCopy = {
	fallback: string;
	unsupportedList: string;
	unsupportedMark: string;
	cancel: string;
	stage: Record<GenerationStageId, string>;
	stageState: Record<GenerationStageState, string>;
	status: Record<GenerationStatusCode, string>;
	warning: Record<GenerationWarningCode, string>;
};

const EN: GenerationCopy = {
	fallback: 'Basic draft — AI did not rewrite this document.',
	unsupportedList: 'Unsupported by the record',
	unsupportedMark: 'This passage is not supported by the record.',
	cancel: 'Cancel',
	stage: { tailor_cv: 'Tailor CV' },
	stageState: {
		pending: 'Pending',
		running: 'In progress',
		done: 'Done',
		failed: 'Failed'
	},
	status: {
		ok: 'Generated with AI.',
		rate_limited: 'Provider rate limit reached. Try again shortly.',
		timeout: 'The AI took too long. Showing the basic draft.',
		unauthorized: 'The provider rejected the key. Check the connection.',
		schema_invalid: "The AI response wasn't usable. Showing the basic draft.",
		aborted: 'Generation cancelled',
		unknown: 'Something did not go as expected in this step.'
	},
	warning: {
		unsupported_claim: 'A claim in this section is not supported by the record.',
		schema_repaired: 'The AI response was repaired to match the schema.',
		truncated: 'This section was truncated.'
	}
};

const PT: GenerationCopy = {
	fallback: 'Rascunho básico — a IA não reescreveu este documento.',
	unsupportedList: 'Sem respaldo no histórico',
	unsupportedMark: 'Este trecho não tem respaldo no histórico.',
	cancel: 'Cancelar',
	stage: { tailor_cv: 'Adaptar CV' },
	stageState: {
		pending: 'Pendente',
		running: 'Em andamento',
		done: 'Concluído',
		failed: 'Falhou'
	},
	status: {
		ok: 'Gerado com IA.',
		rate_limited: 'Limite do provedor atingido. Tente em instantes.',
		timeout: 'A IA demorou demais. Mostramos o rascunho básico.',
		unauthorized: 'O provedor recusou a chave. Verifique a conexão.',
		schema_invalid: 'A IA não respondeu de forma utilizável. Mostramos o rascunho básico.',
		aborted: 'Geração cancelada',
		unknown: 'Algo não saiu como esperado nesta etapa.'
	},
	warning: {
		unsupported_claim: 'Há uma afirmação nesta seção sem respaldo no histórico.',
		schema_repaired: 'A resposta da IA foi reparada para caber no esquema.',
		truncated: 'Esta seção foi truncada.'
	}
};

export function generationCopy(lang: GenerationLang): GenerationCopy {
	return lang === 'pt' ? PT : EN;
}

export function normalizeStatusCode(code: string | undefined): GenerationStatusCode {
	if (code && (GENERATION_STATUS_CODES as readonly string[]).includes(code)) {
		return code as GenerationStatusCode;
	}
	return 'unknown';
}

export function statusTone(code: GenerationStatusCode): 'ok' | 'caution' | 'fail' {
	if (code === 'ok') return 'ok';
	if (code === 'aborted') return 'caution';
	if (code === 'unknown') return 'fail';
	return 'caution';
}

export function statusMessage(code: string | undefined, lang: GenerationLang): string {
	return generationCopy(lang).status[normalizeStatusCode(code)];
}

export function warningMessage(code: GenerationWarningCode, lang: GenerationLang): string {
	return generationCopy(lang).warning[code];
}

export function unsupportedWithoutSpan(claims: readonly GenerationClaim[]): GenerationClaim[] {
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
	{ type: 'text'; value: string } | { type: 'mark'; value: string; claim: GenerationClaim };

export function markUnsupportedClaims(
	markdown: string,
	claims: readonly GenerationClaim[]
): MarkedPart[] {
	const marks = claims
		.filter((claim) => {
			if (claim.supported || !claim.span) return false;
			const { start, end } = claim.span;
			return start >= 0 && end > start && end <= markdown.length;
		})
		.sort((a, b) => a.span!.start - b.span!.start);

	const parts: MarkedPart[] = [];
	let cursor = 0;
	for (const claim of marks) {
		const { start, end } = claim.span!;
		if (start < cursor) continue;
		if (start > cursor) parts.push({ type: 'text', value: markdown.slice(cursor, start) });
		parts.push({ type: 'mark', value: markdown.slice(start, end), claim });
		cursor = end;
	}
	if (cursor < markdown.length) parts.push({ type: 'text', value: markdown.slice(cursor) });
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

export function renderSectionHtml(section: GenerationSection, lang: GenerationLang): string {
	const copy = generationCopy(lang);
	return markUnsupportedClaims(section.markdown, section.claims)
		.map((part) => {
			if (part.type === 'text') return inlineMarkdown(part.value);
			const id = `claim-${part.claim.id}`;
			return (
				`<mark class="generation-claim" tabindex="0" data-claim="${escapeHtml(part.claim.id)}" ` +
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

export function viewFromOutcome(input: {
	lang: GenerationLang;
	aborted?: boolean;
	ok?: boolean;
	via?: string;
	source?: 'llm' | 'fallback';
	code?: string;
	errorCode?: string;
	title?: string;
	html?: string;
	markdown?: string;
}): GenerationViewModel {
	if (input.aborted) {
		return {
			status: { source: 'fallback', code: 'aborted' },
			warnings: [],
			sections: [],
			stages: [{ id: 'tailor_cv', state: 'failed' }]
		};
	}

	const source =
		input.source ?? (input.via === 'llm' ? 'llm' : input.via ? 'fallback' : 'fallback');
	const rawCode =
		input.ok === false ? (input.errorCode ?? input.code ?? 'unknown') : (input.code ?? 'ok');
	const markdown = input.markdown ?? (input.html ? htmlToMarkdown(input.html) : '');
	const failed = input.ok === false || normalizeStatusCode(rawCode) !== 'ok';

	return {
		status: { source, code: rawCode },
		warnings: [],
		sections: markdown
			? [
					{
						id: 'body',
						title: input.title ?? 'CV',
						markdown,
						claims: []
					}
				]
			: [],
		stages: [{ id: 'tailor_cv', state: failed ? 'failed' : 'done' }]
	};
}

export function runningView(): GenerationViewModel {
	return {
		status: { source: 'llm', code: 'ok' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'running' }]
	};
}

const SUMMARY_MD = 'Led **platform reliability** for the hiring desk and cut incident time.';
const MARKED_PHRASE = 'cut incident time';
const MARKED_START = SUMMARY_MD.indexOf(MARKED_PHRASE);

export const GENERATION_FIXTURES = {
	okMarked: {
		status: { source: 'llm', code: 'ok' },
		warnings: [],
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				markdown: SUMMARY_MD,
				claims: [
					{
						id: 'c-span',
						text: MARKED_PHRASE,
						supported: false,
						span: { start: MARKED_START, end: MARKED_START + MARKED_PHRASE.length }
					}
				]
			}
		],
		stages: [{ id: 'tailor_cv', state: 'done' }]
	},
	unsupportedList: {
		status: { source: 'llm', code: 'ok' },
		warnings: [{ code: 'unsupported_claim', sectionId: 'summary' }],
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				markdown: 'Led the hiring desk.',
				claims: [{ id: 'c-null', text: 'Cut MTTR by 40%.', supported: false, span: null }]
			}
		],
		stages: [{ id: 'tailor_cv', state: 'done' }]
	},
	fallback: {
		status: { source: 'fallback', code: 'ok' },
		warnings: [],
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				markdown: 'Jane Doe — Platform Engineer.',
				claims: []
			}
		],
		stages: [{ id: 'tailor_cv', state: 'done' }]
	},
	rateLimited: {
		status: { source: 'fallback', code: 'rate_limited' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	timeout: {
		status: { source: 'fallback', code: 'timeout' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	unauthorized: {
		status: { source: 'fallback', code: 'unauthorized' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	schemaInvalid: {
		status: { source: 'fallback', code: 'schema_invalid' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	aborted: {
		status: { source: 'fallback', code: 'aborted' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	unknown: {
		status: { source: 'fallback', code: 'provider_exploded' },
		warnings: [],
		sections: [],
		stages: [{ id: 'tailor_cv', state: 'failed' }]
	},
	warnings: {
		status: { source: 'llm', code: 'ok' },
		warnings: [
			{ code: 'schema_repaired', sectionId: 'summary' },
			{ code: 'truncated', sectionId: 'summary' }
		],
		sections: [
			{
				id: 'summary',
				title: 'Summary',
				markdown: 'Led the hiring desk.',
				claims: []
			}
		],
		stages: [{ id: 'tailor_cv', state: 'done' }]
	},
	running: runningView()
} as const satisfies Record<string, GenerationViewModel>;
