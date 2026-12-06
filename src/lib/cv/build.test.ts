import { describe, expect, it } from 'vitest';
import {
	assembleCvHtmlFromTailored,
	buildCvHtml,
	emphasizeProfileForJob,
	renderSkillsHtml
} from './build';
import { getTemplate, CURATED_TEMPLATES } from '$lib/domain/template';
import type { Profile } from '$lib/domain/profile';
import type { JobTarget } from '$lib/domain/application';

const profile: Profile = {
	id: 'p1',
	updatedAt: new Date().toISOString(),
	identity: {
		fullName: 'Jordan Example',
		email: 'jordan@example.com',
		headline: 'Platform Engineer',
		location: 'Boston, MA',
		phone: '+1 (555) 010-0000'
	},
	summary: 'Builds reliable data platforms on AWS.',
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2022',
			end: 'Present',
			bullets: ['Led PostgreSQL upgrade on Aurora', 'Built Step Functions recovery workflow']
		}
	],
	leadership: [
		{
			id: 'l1',
			title: 'Volunteer mentor',
			company: 'Local coding club',
			start: '2021',
			end: '2023',
			bullets: ['Mentored weekend workshops']
		}
	],
	education: [
		{
			id: 'ed1',
			school: 'State University',
			degree: 'B.Sc. CS',
			start: '2018',
			end: '2022',
			details: []
		}
	],
	skills: ['TypeScript', 'AWS', 'PostgreSQL'],
	languages: ['English', 'Portuguese'],
	links: ['https://example.com'],
	rawSources: [],
	needsUserInput: []
};

const job: JobTarget = {
	source: 'paste',
	rawText: 'Senior Platform Engineer — AWS TypeScript',
	companyName: 'Northwind',
	jobTitle: 'Senior Platform Engineer',
	keywords: ['typescript', 'aws']
};

describe('CURATED_TEMPLATES', () => {
	it('exposes institutional models with source metadata', () => {
		const ids = CURATED_TEMPLATES.map((t) => t.id);
		expect(ids).toEqual([
			'harvard-college',
			'stanford-career',
			'oxford-traditional',
			'europass',
			'br-estrategico',
			'yale-ocs',
			'blank'
		]);
		for (const t of CURATED_TEMPLATES.filter((x) => x.kind === 'curated')) {
			expect(t.source?.org).toBeTruthy();
			expect(t.source?.url).toMatch(/^https?:\/\//);
		}
	});
});

describe('buildCvHtml', () => {
	it('uses only profile facts and respects harvard education-first order', () => {
		const html = buildCvHtml({
			profile,
			template: getTemplate('harvard-college'),
			job,
			lang: 'en'
		});
		expect(html).toContain('Jordan Example');
		expect(html).toContain('Acme Cloud');
		expect(html).toContain('State University');
		expect(html).toContain('Leadership');
		expect(html).toContain('Mentored weekend workshops');
		expect(html).not.toContain('Invented Corp');
		expect(html).not.toContain('Northwind');

		const edu = html.indexOf('Education');
		const exp = html.indexOf('Experience');
		expect(edu).toBeGreaterThan(-1);
		expect(exp).toBeGreaterThan(edu);
	});

	it('renders distinct Europass job titles without repeating a title used in place of an employer', () => {
		const html = buildCvHtml({
			profile: {
				...profile,
				identity: { fullName: 'Jordan Example' },
				experience: [
					profile.experience[0]!,
					{
						id: 'independent',
						title: 'Independent Repair Technician',
						location: 'Cleveland, OH',
						bullets: ['Repaired donated computers']
					},
					{
						id: 'company-only',
						company: 'Elm Cooperative',
						bullets: ['Sorted requested records']
					}
				]
			},
			template: getTemplate('europass'),
			lang: 'en'
		});
		expect(html).toMatch(
			/Acme Cloud<\/strong>[^<]*<span class="doc-dates">2022 – Present<\/span><br>Platform Engineer/
		);
		expect(html.match(/Independent Repair Technician/g)).toHaveLength(1);
		expect(html).toContain('<strong>Elm Cooperative</strong></p>');
	});

	it('puts languages before skills for europass', () => {
		const html = buildCvHtml({
			profile,
			template: getTemplate('europass'),
			lang: 'en'
		});
		const langIdx = html.indexOf('Language Skills');
		const skillsIdx = html.indexOf('Personal Skills');
		expect(langIdx).toBeGreaterThan(-1);
		expect(skillsIdx).toBeGreaterThan(langIdx);
	});

	it('omits empty leadership without inventing entries', () => {
		const noLead: Profile = { ...profile, leadership: [] };
		const html = buildCvHtml({
			profile: noLead,
			template: getTemplate('harvard-college')
		});
		expect(html).not.toContain('Leadership');
	});

	it('renders BR estratégico company-first and categorized skills', () => {
		const brProfile: Profile = {
			...profile,
			identity: {
				fullName: 'Ana Exemplo',
				email: 'jordan@example.com',
				headline: 'Engenheira de Software',
				location: 'Salvador, Brasil',
				phone: '+55 12 0000-0000'
			},
			summary:
				'Profissional com 3 anos de experiência atuando com TypeScript e AWS. Destaque em pipelines.',
			experience: [
				{
					id: 'e1',
					title: 'Engenheira Pleno',
					company: 'Empresa Exemplo',
					start: '07/2025',
					end: 'Presente',
					location: 'Remoto',
					bullets: ['Desenvolvi componente em TypeScript, reduzindo duplicação em 40%.']
				}
			],
			education: [
				{
					id: 'ed1',
					school: 'Centro Universitário Exemplo',
					degree: 'Análise e Desenvolvimento de Sistemas',
					start: '02/2023',
					end: '06/2025',
					details: ['Engenharia de Software, Métodos Ágeis']
				}
			],
			skills: ['Linguagens: TypeScript, Python', 'Cloud & Infra: AWS']
		};
		const html = buildCvHtml({
			profile: brProfile,
			template: getTemplate('br-estrategico'),
			lang: 'pt'
		});
		expect(html).toContain('Habilidades');
		expect(html).toContain('Experiência');
		expect(html).toContain('Educação');
		expect(html).toContain('Empresa Exemplo');
		const expHeading = html.indexOf('Experiência');
		const companyIdx = html.indexOf('Empresa Exemplo', expHeading);
		const titleIdx = html.indexOf('Engenheira Pleno', expHeading);
		expect(companyIdx).toBeGreaterThan(-1);
		expect(titleIdx).toBeGreaterThan(companyIdx);
		const eduHeading = html.indexOf('Educação');
		const schoolIdx = html.indexOf('Centro Universitário Exemplo', eduHeading);
		const degreeIdx = html.indexOf('Análise e Desenvolvimento de Sistemas', eduHeading);
		expect(schoolIdx).toBeGreaterThan(-1);
		expect(degreeIdx).toBeGreaterThan(schoolIdx);
		expect(html).toContain('<strong>Linguagens:</strong>');
		expect(html).not.toContain('Invented Corp');
		const education = html.slice(html.indexOf('Educação'));
		expect(education).toContain('class="doc-role"');
		expect(education).toContain('02/2023 – 06/2025');
		expect(education).toContain('Análise e Desenvolvimento de Sistemas');
	});

	it('repairs a summary that starts the next sentence inside a leftover token', () => {
		const html = buildCvHtml({
			profile: {
				...profile,
				summary:
					'Formação em Engenharia de Software. js) e o ecossistema AWS Serverless para produtos internos.'
			},
			template: getTemplate('br-estrategico'),
			lang: 'pt'
		});
		expect(html).toContain('Software.js)');
		expect(html).not.toMatch(/Software\.\s+js\)/);
	});

	it('prints role and company when both are known', () => {
		const html = buildCvHtml({
			profile,
			template: getTemplate('yale-ocs'),
			lang: 'en'
		});
		const roleStart = html.indexOf('class="doc-role"');
		const role = html.slice(roleStart, html.indexOf('</div>', roleStart));
		expect(role).toContain('Platform Engineer');
		expect(role).toContain('Acme Cloud');
	});

	it('emphasizes job-overlapping bullets without rewriting them', () => {
		const emphasized = emphasizeProfileForJob(profile, job);
		expect(emphasized.skills[0]?.toLowerCase()).toMatch(/typescript|aws/);
		expect(emphasized.experience[0]?.bullets).toEqual(
			expect.arrayContaining([
				'Led PostgreSQL upgrade on Aurora',
				'Built Step Functions recovery workflow'
			])
		);
	});

	it('reorders bullets that mention mustHave even when stored keywords are stopwords', () => {
		const noisyJob: JobTarget = {
			source: 'paste',
			rawText: `Backend Engineer
Requisitos:
- Spring Boot
- Kafka
`,
			jobTitle: 'Backend Engineer',
			keywords: ['com', 'ncia']
		};
		const mixed: Profile = {
			...profile,
			experience: [
				{
					id: 'e1',
					title: 'Engineer',
					company: 'Acme Cloud',
					start: '2022',
					end: 'Present',
					bullets: [
						'Mentored weekend workshops for newcomers',
						'Implemented Spring Boot APIs for partner integrations'
					]
				}
			]
		};
		const emphasized = emphasizeProfileForJob(mixed, noisyJob);
		expect(emphasized.experience[0]?.bullets[0]).toMatch(/Spring Boot/);
	});

	it('reorders from a stored JobSpec even when the posting keywords are empty', () => {
		const quietJob: JobTarget = {
			source: 'paste',
			rawText: 'Northwind Labs is hiring.',
			jobTitle: 'Backend Engineer',
			keywords: []
		};
		const mixed: Profile = {
			...profile,
			experience: [
				{
					id: 'e1',
					title: 'Engineer',
					company: 'Acme Cloud',
					start: '2022',
					end: 'Present',
					bullets: ['Mentored weekend workshops for newcomers', 'Owned production APIs']
				}
			]
		};
		const emphasized = emphasizeProfileForJob(mixed, quietJob, {
			keywords: [],
			mustHave: ['production APIs'],
			excerpt: 'Northwind Labs is hiring.',
			edited: true,
			sourceHash: 'abcd1234'
		});
		expect(emphasized.experience[0]?.bullets[0]).toMatch(/production APIs/i);
	});
});

describe('renderSkillsHtml', () => {
	it('formats category lines', () => {
		const html = renderSkillsHtml(['Linguagens: PHP, JS'], true);
		expect(html).toContain('<strong>Linguagens:</strong>');
	});
});

describe('assembleCvHtmlFromTailored', () => {
	it('rejoins soft-wrapped bullets into one list item', () => {
		const html = assembleCvHtmlFromTailored({
			template: getTemplate('harvard-college'),
			lang: 'en',
			headerLines: ['Jordan Example'],
			sections: [
				{
					id: 'experience',
					body: 'Engineer · Acme\n- Built a secure export with AWS\nLambda and S3.\n- Other win.'
				}
			]
		});
		expect(html).toContain('<li>Built a secure export with AWS Lambda and S3.</li>');
		expect(html).toContain('<li>Other win.</li>');
		expect(html).not.toMatch(/<li>Lambda/);
	});
});
