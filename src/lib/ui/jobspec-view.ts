/**
 * JobSpec desk copy and chip validation.
 * Caps, hash, normalize, derive, and stale/re-derive live in
 * `$lib/job/application-job-spec` — persist via existing `saveApplication`.
 * Extract stays optional; this adapter never calls the extract route.
 */

import type { Application, ApplicationJobSpec } from '$lib/domain/application';
import { createPausableTimer, type PausableTimer } from '$lib/ux/pausable-timer';
import {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	normalizeKeywords,
	normalizeMustHave,
	resolveApplicationJobSpec
} from '$lib/job/application-job-spec';

/** Idle delay before an excerpt keystroke is persisted. Blur flushes sooner. */
export const JOBSPEC_EXCERPT_SAVE_MS = 400;

/** Auto-hide for the silent re-derive notice. Same window as studio ok-notices. */
export const JOBSPEC_UPDATED_NOTICE_MS = 4500;

export type JobSpecLang = 'en' | 'pt';

export {
	JOBSPEC_EXCERPT_CHARS,
	JOBSPEC_KEYWORD_CHARS,
	JOBSPEC_KEYWORD_MAX,
	JOBSPEC_MUST_HAVE_CHARS,
	JOBSPEC_MUST_HAVE_MAX,
	deriveApplicationJobSpec,
	isJobSpecStale,
	jobSourceHash,
	normalizeApplicationJobSpec,
	normalizeExcerpt,
	normalizeKeywords,
	normalizeMustHave,
	resolveApplicationJobSpec,
	type JobSpecViewModel
} from '$lib/job/application-job-spec';

/** Desk alias for the #108 resolver. */
export const jobSpecView = resolveApplicationJobSpec;

export type JobSpecCopy = {
	title: string;
	lead: string;
	keywords: string;
	keywordsHint: string;
	mustHave: string;
	mustHaveHint: string;
	excerpt: string;
	excerptHint: string;
	addKeyword: string;
	addMustHave: string;
	keywordField: string;
	mustHaveField: string;
	removeKeyword: (term: string) => string;
	removeMustHave: (term: string) => string;
	stale: string;
	rederive: string;
	rederiveTitle: string;
	rederiveDescription: string;
	rederiveConfirm: string;
	updated: string;
	dismissUpdated: string;
	cancel: string;
	count: (n: number, max: number) => string;
	emptyChip: string;
	tooLong: (max: number) => string;
	atLimit: (max: number) => string;
	duplicate: string;
};

const EN: JobSpecCopy = {
	title: 'Job posting requirements',
	lead: 'Keywords and must-haves are requirements from the posting — never facts about the candidate.',
	keywords: 'Keywords',
	keywordsHint: 'Terms the posting asks for. Not skills you claim.',
	mustHave: 'Must-have',
	mustHaveHint: 'Requirements listed in the posting. Not your experience.',
	excerpt: 'Posting excerpt',
	excerptHint: 'A short excerpt of the posting, not a candidate summary.',
	addKeyword: 'Add keyword',
	addMustHave: 'Add must-have',
	keywordField: 'New keyword from the posting',
	mustHaveField: 'New must-have from the posting',
	removeKeyword: (term) => `Remove keyword ${term}`,
	removeMustHave: (term) => `Remove must-have ${term}`,
	stale: 'The job posting changed since your edit',
	rederive: 'Re-derive from the posting',
	rederiveTitle: 'Re-derive job requirements?',
	rederiveDescription:
		'This replaces your edited keywords, must-haves, and excerpt with a fresh read of the posting. Requirements stay those of the role, not facts about the candidate.',
	rederiveConfirm: 'Re-derive',
	updated: 'Requirements updated',
	dismissUpdated: 'Dismiss requirements updated',
	cancel: 'Cancel',
	count: (n, max) => `${n} / ${max}`,
	emptyChip: 'Add a requirement from the posting.',
	tooLong: (max) => `Keep each requirement to ${max} characters.`,
	atLimit: (max) => `This list already has ${max} requirements from the posting.`,
	duplicate: 'That posting requirement is already listed.'
};

const PT: JobSpecCopy = {
	title: 'Requisitos da vaga',
	lead: 'Palavras-chave e must-haves são requisitos da vaga — nunca fatos do candidato.',
	keywords: 'Palavras-chave',
	keywordsHint: 'Termos que o anúncio pede. Não são habilidades que você declara.',
	mustHave: 'Obrigatório',
	mustHaveHint: 'Requisitos listados no anúncio. Não são a sua experiência.',
	excerpt: 'Trecho do anúncio',
	excerptHint: 'Um recorte curto da vaga, não um resumo do candidato.',
	addKeyword: 'Adicionar palavra-chave',
	addMustHave: 'Adicionar obrigatório',
	keywordField: 'Nova palavra-chave da vaga',
	mustHaveField: 'Novo obrigatório da vaga',
	removeKeyword: (term) => `Remover palavra-chave ${term}`,
	removeMustHave: (term) => `Remover obrigatório ${term}`,
	stale: 'A vaga mudou desde a sua edição',
	rederive: 'Rederivar da vaga',
	rederiveTitle: 'Rederivar os requisitos da vaga?',
	rederiveDescription:
		'Isto substitui as palavras-chave, os obrigatórios e o trecho editados por uma leitura nova do anúncio. Os requisitos continuam sendo da vaga, não fatos do candidato.',
	rederiveConfirm: 'Rederivar',
	updated: 'Requisitos atualizados',
	dismissUpdated: 'Dispensar requisitos atualizados',
	cancel: 'Cancelar',
	count: (n, max) => `${n} / ${max}`,
	emptyChip: 'Adicione um requisito da vaga.',
	tooLong: (max) => `Cada requisito cabe em ${max} caracteres.`,
	atLimit: (max) => `Esta lista já tem ${max} requisitos da vaga.`,
	duplicate: 'Esse requisito da vaga já está na lista.'
};

export function jobspecCopy(lang: JobSpecLang): JobSpecCopy {
	return lang === 'pt' ? PT : EN;
}

export type ChipKind = 'keyword' | 'mustHave';

export function chipError(
	kind: ChipKind,
	value: string,
	existing: readonly string[],
	lang: JobSpecLang
): string | null {
	const copy = jobspecCopy(lang);
	const trimmed = value.trim();
	if (!trimmed) return copy.emptyChip;
	const maxChars = kind === 'keyword' ? JOBSPEC_KEYWORD_CHARS : JOBSPEC_MUST_HAVE_CHARS;
	if (trimmed.length > maxChars) return copy.tooLong(maxChars);
	const maxCount = kind === 'keyword' ? JOBSPEC_KEYWORD_MAX : JOBSPEC_MUST_HAVE_MAX;
	if (existing.length >= maxCount) return copy.atLimit(maxCount);
	if (existing.some((item) => item.trim().toLowerCase() === trimmed.toLowerCase())) {
		return copy.duplicate;
	}
	return null;
}

export function addChip(
	kind: ChipKind,
	value: string,
	existing: readonly string[]
): { next: string[]; error: string | null } {
	const error = chipError(kind, value, existing, 'en');
	if (error) return { next: [...existing], error };
	const next =
		kind === 'keyword'
			? normalizeKeywords([...existing, value])
			: normalizeMustHave([...existing, value]);
	return { next, error: null };
}

/** Clip pasted excerpt at 2000 without sending the caret to the end. */
export function clipExcerptInput(value: string, caret: number): { value: string; caret: number } {
	if (value.length <= JOBSPEC_EXCERPT_CHARS) {
		return { value, caret: Math.min(Math.max(caret, 0), value.length) };
	}
	return {
		value: value.slice(0, JOBSPEC_EXCERPT_CHARS),
		caret: Math.min(Math.max(caret, 0), JOBSPEC_EXCERPT_CHARS)
	};
}

/**
 * Persist a spec onto the application that was being edited.
 * If the desk has already switched to another id, load/save that stored
 * application instead of writing into the current one.
 */
export function saveJobSpecForId(
	appId: string,
	spec: ApplicationJobSpec,
	current: Application | null,
	load: (id: string) => Application | null,
	save: (app: Application) => void
): Application | null {
	if (current?.id === appId) {
		const next = { ...current, jobSpec: spec };
		save(next);
		return next;
	}
	const stored = load(appId);
	if (!stored) return current;
	save({ ...stored, jobSpec: spec });
	return current;
}

/** Start the auto-hide timer; pause while the notice is focused or hovered. */
export function startUpdatedNoticeTimer(
	hide: () => void,
	ms = JOBSPEC_UPDATED_NOTICE_MS
): PausableTimer {
	return createPausableTimer(hide, ms);
}
