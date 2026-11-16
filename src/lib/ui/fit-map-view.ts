/**
 * Fit-map desk copy and the derived result the panel renders.
 * Matching lives in `$lib/fit/fit-map` — this adapter never stores the payload.
 */
import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import {
	buildFitMap,
	type EvidenceSection,
	type FitLang,
	type FitMapResult,
	type FitStatus
} from '$lib/fit/fit-map';
import { resolveApplicationJobSpec } from '$lib/job/application-job-spec';
import {
	requirementStatusCopy,
	requirementStatusFromFit,
	requirementStatusLabel
} from './requirement-row';

export type FitMapViewLang = FitLang;

export type FitMapCopy = {
	title: string;
	lead: string;
	provenance: string;
	mustHave: string;
	keyword: string;
	covered: string;
	partial: string;
	gap: string;
	emptyJdTitle: string;
	emptyJdBody: string;
	emptyProfileTitle: string;
	emptyProfileBody: string;
	editProfile: string;
	gapAction: string;
	itemAria: (term: string, status: string) => string;
	section: Record<EvidenceSection, string>;
};

const EN: FitMapCopy = {
	title: 'Fit map',
	lead: 'Each posting requirement is covered, partial, or a gap. Citations come only from your profile.',
	provenance: 'Based only on your profile. The job posting is not used as evidence.',
	mustHave: 'Must-have',
	keyword: 'Keywords',
	...requirementStatusCopy('en'),
	emptyJdTitle: 'Fit map needs a job posting',
	emptyJdBody:
		'Paste or fetch a posting with requirements to build the map. CV and letter can still be generated from your profile.',
	emptyProfileTitle: 'Add evidence to your profile',
	emptyProfileBody:
		'The map needs a summary, experience, education, skills, languages, or certifications. Name and contact details alone are not enough.',
	editProfile: 'Edit profile',
	gapAction: 'Add this to your profile',
	section: {
		headline: 'Headline',
		summary: 'Summary',
		experience: 'Experience',
		leadership: 'Leadership',
		education: 'Education',
		skills: 'Skills',
		languages: 'Languages',
		certifications: 'Certifications'
	}
};

const PT: FitMapCopy = {
	title: 'Mapa de aderência',
	lead: 'Cada requisito do anúncio aparece coberto, parcial ou em falta. As citações vêm só do seu perfil.',
	provenance: 'Com base apenas no seu perfil. O anúncio da vaga não entra como evidência.',
	mustHave: 'Obrigatórios',
	keyword: 'Palavras-chave',
	...requirementStatusCopy('pt'),
	emptyJdTitle: 'O mapa de aderência precisa de um anúncio',
	emptyJdBody:
		'Cole ou busque um anúncio com requisitos para montar o mapa. CV e carta ainda podem ser gerados a partir do perfil.',
	emptyProfileTitle: 'Inclua evidências no perfil',
	emptyProfileBody:
		'O mapa precisa de um resumo, experiência, formação, competências, idiomas ou certificações. Nome e contato sozinhos não bastam.',
	editProfile: 'Editar perfil',
	gapAction: 'Inclua isto no perfil',
	section: {
		headline: 'Título',
		summary: 'Resumo',
		experience: 'Experiência',
		leadership: 'Liderança',
		education: 'Formação',
		skills: 'Competências',
		languages: 'Idiomas',
		certifications: 'Certificações'
	}
};

export function fitMapCopy(lang: FitMapViewLang): FitMapCopy {
	return lang === 'pt' ? PT : EN;
}

export function fitStatusLabel(status: FitStatus, copy: FitMapCopy): string {
	return requirementStatusLabel(requirementStatusFromFit(status), copy);
}

/** Same spec the JobSpec editor persists, plus a blank posting still gates as `jd_empty`. */
export function fitMapResultFor(
	job: JobTarget,
	jobSpec: ApplicationJobSpec | null | undefined,
	profile: Profile | null | undefined,
	lang: FitMapViewLang
): FitMapResult {
	const spec = resolveApplicationJobSpec(job, jobSpec).spec;
	return buildFitMap({ spec, profile, lang, jobText: job.rawText });
}
