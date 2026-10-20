import { emptyProfile, type Profile } from '$lib/domain/profile';
import type { HistoryId } from '../types';

/** Frozen stamp so fixtures never pick up wall-clock time. */
export const FIXTURE_STAMP = '2026-03-01T12:00:00.000Z';

function freeze(partial: Parameters<typeof emptyProfile>[0] & { id: string }): Profile {
	return { ...emptyProfile(partial), updatedAt: FIXTURE_STAMP };
}

/** Early-career Portuguese candidate — fictional, PII-free. */
export function juniorPtHistory(): Profile {
	return freeze({
		id: 'eval-junior-pt',
		identity: {
			fullName: 'Rita Example',
			email: 'rita.example@example.com',
			phone: '+351 555 010 100',
			location: 'Lisboa, Portugal',
			headline: 'Desenvolvedora júnior'
		},
		summary:
			'Recém-licenciada em informática que apoia documentação e páginas internas em HTML, CSS e JavaScript.',
		experience: [
			{
				id: 'eval-junior-exp-0',
				company: 'Linden Soft',
				title: 'Estagiária',
				start: 'set. 2023',
				end: 'Presente',
				location: 'Lisboa',
				bullets: [
					'Apoiou a documentação das APIs internas em JavaScript.',
					'Atualizou páginas internas com HTML e CSS segundo o guia visual.',
					'Reduziu o tempo de revisão das páginas em 10%.'
				]
			}
		],
		leadership: [
			{
				id: 'eval-junior-lead-0',
				company: 'Clube Pixel',
				title: 'Mentora de estudo',
				start: '2022',
				end: '2023',
				bullets: ['Organizou sessões semanais de HTML e CSS para colegas do instituto.']
			}
		],
		education: [
			{
				id: 'eval-junior-edu-0',
				school: 'Instituto Pixel',
				degree: 'Licenciatura em Informática',
				start: '2020',
				end: '2023',
				details: ['Projeto final: sítio de documentação para uma API de exemplo.']
			}
		],
		skills: ['HTML', 'CSS', 'JavaScript', 'Git'],
		languages: ['Português (nativo)', 'Inglês (intermédio)'],
		links: ['https://example.com/rita'],
		rawSources: [],
		needsUserInput: []
	});
}

/** Mid/senior English-language candidate — fictional, PII-free. */
export function seniorEnHistory(): Profile {
	return freeze({
		id: 'eval-senior-en',
		identity: {
			fullName: 'Morgan Example',
			email: 'morgan.example@example.com',
			phone: '+1 (555) 010-2041',
			location: 'Boston, MA',
			headline: 'Senior Software Engineer'
		},
		summary:
			'Engineer with eight years building reliable web products. Cares about clear writing, measured impact, and mentoring.',
		experience: [
			{
				id: 'eval-senior-exp-0',
				company: 'Northwind Labs',
				title: 'Senior Software Engineer',
				start: '2021',
				end: 'Present',
				location: 'Remote',
				bullets: [
					'Led redesign of onboarding flows; cut time-to-first-value by 28%.',
					'Owned TypeScript and SvelteKit services serving internal operators.',
					'Mentored three engineers and introduced structured code review rituals.'
				]
			},
			{
				id: 'eval-senior-exp-1',
				company: 'Acme Cloud',
				title: 'Software Engineer',
				start: 'Jan 2020',
				end: '2021',
				location: 'Cambridge, MA',
				bullets: [
					'Shipped billing APIs used by forty enterprise customers.',
					'Reduced p95 latency 35% through query and cache work.'
				]
			}
		],
		leadership: [
			{
				id: 'eval-senior-lead-0',
				company: 'Campus Coding Club',
				title: 'President',
				start: '2014',
				end: '2016',
				bullets: ['Grew membership from 20 to 90 and ran weekly workshops.']
			}
		],
		education: [
			{
				id: 'eval-senior-edu-0',
				school: 'Example University',
				degree: 'B.S. Computer Science',
				start: '2012',
				end: '2016',
				details: ['Coursework: algorithms, databases, HCI']
			}
		],
		skills: ['TypeScript', 'SvelteKit', 'Node.js', 'PostgreSQL', 'Technical writing'],
		languages: ['English (native)', 'Portuguese (intermediate)'],
		links: ['https://example.com/morgan'],
		rawSources: [],
		needsUserInput: []
	});
}

/** Career-changer Portuguese candidate — teacher to data analyst. Fictional. */
export function careerChangerPtHistory(): Profile {
	return freeze({
		id: 'eval-career-changer-pt',
		identity: {
			fullName: 'Paulo Example',
			email: 'paulo.example@example.com',
			phone: '+351 555 010 200',
			location: 'Porto, Portugal',
			headline: 'Analista de dados em transição'
		},
		summary:
			'Professor de matemática que concluiu um bootcamp de análise de dados e agora trabalha com SQL e Python.',
		experience: [
			{
				id: 'eval-cc-exp-0',
				company: 'Cedar Grove',
				title: 'Analista de dados júnior',
				start: 'jan. 2025',
				end: 'Presente',
				location: 'Porto',
				bullets: [
					'Construiu relatórios em SQL e Python para a equipa pedagógica.',
					'Documentou um painel semanal com as métricas de frequência.'
				]
			},
			{
				id: 'eval-cc-exp-1',
				company: 'Colégio Horizonte',
				title: 'Professor de Matemática',
				start: 'set. 2018',
				end: 'dez. 2024',
				location: 'Porto',
				bullets: [
					'Leccionou matemática do secundário a três turmas por ano.',
					'Melhorou a taxa de entrega de trabalhos em 15% com um calendário partilhado.'
				]
			}
		],
		leadership: [
			{
				id: 'eval-cc-lead-0',
				company: 'Colégio Horizonte',
				title: 'Coordenador do clube de xadrez',
				start: '2019',
				end: '2024',
				bullets: ['Organizou torneios mensais e um encontro inter-escolas.']
			}
		],
		education: [
			{
				id: 'eval-cc-edu-0',
				school: 'Instituto Pixel',
				degree: 'Bootcamp Análise de Dados',
				start: '2024',
				end: '2024',
				details: ['Projeto: painel de frequência escolar em Python e SQL.']
			},
			{
				id: 'eval-cc-edu-1',
				school: 'Universidade do Exemplo',
				degree: 'Licenciatura em Matemática',
				start: '2014',
				end: '2018',
				details: ['Dissertação sobre estatística descritiva para o secundário.']
			}
		],
		skills: ['SQL', 'Python', 'Excel', 'estatística'],
		languages: ['Português (nativo)', 'Inglês (avançado)'],
		links: ['https://example.com/paulo'],
		rawSources: [],
		needsUserInput: []
	});
}

export const HISTORIES: Record<HistoryId, () => Profile> = {
	'junior-pt': juniorPtHistory,
	'senior-en': seniorEnHistory,
	'career-changer-pt': careerChangerPtHistory
};

export const HISTORY_LANG: Record<HistoryId, 'en' | 'pt'> = {
	'junior-pt': 'pt',
	'senior-en': 'en',
	'career-changer-pt': 'pt'
};

export const HISTORY_IDS = Object.keys(HISTORIES) as HistoryId[];
