/**
 * Local JobSpec view adapter. The Eng E-JobSpec server is not in this repo yet;
 * types, copy, fixtures, and client limits live here so the desk can edit
 * Application.jobSpec via the existing save — no new route.
 */

import { fnv1aHex } from '$lib/ai/prompts/hash';
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import { emptyJobTarget } from '$lib/domain/application';
import { buildJobSpec } from '$lib/job/job-spec';

export type JobSpecLang = 'en' | 'pt';

export const JOBSPEC_KEYWORD_MAX = 30;
export const JOBSPEC_KEYWORD_CHARS = 60;
export const JOBSPEC_MUST_HAVE_MAX = 15;
export const JOBSPEC_MUST_HAVE_CHARS = 120;
export const JOBSPEC_EXCERPT_CHARS = 2000;

export type JobSpecViewModel = {
	spec: ApplicationJobSpec;
	stale: boolean;
	silentRederive: boolean;
};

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

export function jobSourceHash(rawText: string): string {
	return fnv1aHex(rawText);
}

function uniqueTrimmed(items: readonly string[], maxCount: number, maxChars: number): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of items) {
		const trimmed = item.trim().slice(0, maxChars);
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(trimmed);
		if (out.length >= maxCount) break;
	}
	return out;
}

export function normalizeKeywords(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_KEYWORD_MAX, JOBSPEC_KEYWORD_CHARS);
}

export function normalizeMustHave(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_MUST_HAVE_MAX, JOBSPEC_MUST_HAVE_CHARS);
}

export function normalizeExcerpt(value: string): string {
	return value.slice(0, JOBSPEC_EXCERPT_CHARS);
}

export function normalizeApplicationJobSpec(spec: ApplicationJobSpec): ApplicationJobSpec {
	return {
		keywords: normalizeKeywords(spec.keywords),
		mustHave: normalizeMustHave(spec.mustHave),
		excerpt: normalizeExcerpt(spec.excerpt),
		edited: spec.edited,
		sourceHash: spec.sourceHash
	};
}

export function deriveApplicationJobSpec(job: JobTarget): ApplicationJobSpec {
	const derived = buildJobSpec(job);
	return normalizeApplicationJobSpec({
		keywords: derived.keywords,
		mustHave: derived.mustHave,
		excerpt: derived.excerpt,
		edited: false,
		sourceHash: jobSourceHash(job.rawText)
	});
}

export function isJobSpecStale(
	spec: ApplicationJobSpec | null | undefined,
	rawText: string
): boolean {
	if (!spec?.edited) return false;
	return spec.sourceHash !== jobSourceHash(rawText);
}

export function jobSpecView(job: JobTarget, stored?: ApplicationJobSpec | null): JobSpecViewModel {
	const hash = jobSourceHash(job.rawText);
	if (!stored) {
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	if (stored.sourceHash !== hash) {
		if (stored.edited) {
			return { spec: normalizeApplicationJobSpec(stored), stale: true, silentRederive: false };
		}
		return { spec: deriveApplicationJobSpec(job), stale: false, silentRederive: true };
	}
	return { spec: normalizeApplicationJobSpec(stored), stale: false, silentRederive: false };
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

/** Anonymous EN posting — invented company, not a candidate narrative. */
export const JOBSPEC_FIXTURE_POSTING = `
Backend Engineer
Northwind Labs — Remote

About the role:
We are hiring a backend engineer to build APIs for operators who care about uptime.

Requirements:
- Java
- Spring Boot
- REST
- SQL
- Kafka
- Kubernetes

Nice to have:
- Open Finance
`.trim();

export const JOBSPEC_FIXTURE_POSTING_CHANGED = `${JOBSPEC_FIXTURE_POSTING}

Also required:
- TypeScript
`.trim();

function fixtureJob(rawText: string): JobTarget {
	return emptyJobTarget({
		source: 'paste',
		rawText,
		companyName: 'Northwind Labs',
		jobTitle: 'Backend Engineer',
		keywords: []
	});
}

function fixtureSpec(
	job: JobTarget,
	overrides: Partial<ApplicationJobSpec> = {}
): ApplicationJobSpec {
	return normalizeApplicationJobSpec({
		...deriveApplicationJobSpec(job),
		...overrides
	});
}

const derivedJob = fixtureJob(JOBSPEC_FIXTURE_POSTING);
const derivedSpec = deriveApplicationJobSpec(derivedJob);

export const JOBSPEC_FIXTURES = {
	derived: {
		job: derivedJob,
		jobSpec: derivedSpec
	},
	edited: {
		job: derivedJob,
		jobSpec: fixtureSpec(derivedJob, {
			keywords: ['java', 'spring-boot', 'uptime'],
			mustHave: ['Own production APIs'],
			excerpt: 'Northwind Labs is hiring a backend engineer.',
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	staleEdited: {
		job: fixtureJob(JOBSPEC_FIXTURE_POSTING_CHANGED),
		jobSpec: fixtureSpec(derivedJob, {
			keywords: ['java', 'hand-edited'],
			mustHave: ['Edited must-have from the posting'],
			excerpt: 'Edited excerpt of the posting.',
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	staleUnedited: {
		job: fixtureJob(JOBSPEC_FIXTURE_POSTING_CHANGED),
		jobSpec: fixtureSpec(derivedJob, {
			edited: false,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	},
	empty: {
		job: emptyJobTarget({ source: 'paste', rawText: '', keywords: [] }),
		jobSpec: null
	},
	atLimit: {
		job: derivedJob,
		jobSpec: fixtureSpec(derivedJob, {
			keywords: Array.from({ length: JOBSPEC_KEYWORD_MAX }, (_, i) => `kw-${i}`),
			mustHave: Array.from({ length: JOBSPEC_MUST_HAVE_MAX }, (_, i) => `must-${i}`),
			excerpt: 'e'.repeat(JOBSPEC_EXCERPT_CHARS),
			edited: true,
			sourceHash: jobSourceHash(JOBSPEC_FIXTURE_POSTING)
		})
	}
} as const;
