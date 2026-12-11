import type { ApplicationLang } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { emptyProfile, cryptoRandomId } from '$lib/domain/profile';

/** Deterministic sample profile for template previews — not a real person. */
export function johnDoeSampleProfile(lang: ApplicationLang = 'en'): Profile {
	if (lang === 'pt')
		return emptyProfile({
			id: 'sample-joana',
			identity: {
				fullName: 'Joana Exemplo',
				email: 'joana@example.com',
				location: 'Campinas, Brasil',
				headline: 'Engenheira de software'
			},
			summary:
				'Engenheira de software com experiência em produtos web e trabalho com equipes de atendimento.',
			experience: [
				{
					id: cryptoRandomId(),
					company: 'Estúdio Exemplo',
					title: 'Engenheira de software',
					start: '2021',
					end: 'Atual',
					location: 'Remoto',
					bullets: [
						'Implementou melhorias no fluxo de cadastro e reduziu o tempo de espera em 28%.'
					]
				}
			],
			education: [
				{
					id: cryptoRandomId(),
					school: 'Universidade Exemplo',
					degree: 'Ciência da Computação',
					start: '2014',
					end: '2018',
					details: []
				}
			],
			skills: ['TypeScript', 'SvelteKit', 'PostgreSQL', 'Redação técnica'],
			languages: ['Português (nativo)', 'Inglês (intermediário)']
		});
	return emptyProfile({
		id: 'sample-john-doe',
		identity: {
			fullName: 'John Doe',
			email: 'john.doe@example.com',
			phone: '+1 (555) 010-2040',
			location: 'Boston, MA',
			headline: 'Software engineer · product-minded builder'
		},
		summary:
			'Engineer with 6 years building reliable web products. Comfortable across the stack; cares about clear writing, measured impact, and mentoring.',
		experience: [
			{
				id: cryptoRandomId(),
				company: 'Northwind Labs',
				title: 'Senior Software Engineer',
				start: '2021',
				end: 'Present',
				location: 'Remote',
				bullets: [
					'Led redesign of onboarding flows; cut time-to-first-value by 28%.',
					'Owned TypeScript + SvelteKit services serving 120k monthly actives.',
					'Mentored three engineers; introduced structured code review rituals.'
				]
			},
			{
				id: cryptoRandomId(),
				company: 'Acme Cloud',
				title: 'Software Engineer',
				start: '2018',
				end: '2021',
				location: 'Cambridge, MA',
				bullets: [
					'Shipped billing APIs used by 40 enterprise customers.',
					'Reduced p95 latency 35% through query and cache work.'
				]
			}
		],
		leadership: [
			{
				id: cryptoRandomId(),
				company: 'Campus Coding Club',
				title: 'President',
				start: '2016',
				end: '2018',
				bullets: ['Grew membership from 20 to 90; ran weekly workshops.']
			}
		],
		education: [
			{
				id: cryptoRandomId(),
				school: 'Example University',
				degree: 'B.S. Computer Science',
				start: '2014',
				end: '2018',
				details: ['Coursework: algorithms, databases, HCI']
			}
		],
		skills: [
			'TypeScript',
			'SvelteKit',
			'Node.js',
			'PostgreSQL',
			'System design',
			'Technical writing'
		],
		languages: ['English (native)', 'Portuguese (intermediate)'],
		links: ['https://example.com/john', 'https://github.com/example'],
		rawSources: [],
		needsUserInput: []
	});
}
