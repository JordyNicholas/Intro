import { describe, expect, it } from 'vitest';
import { buildLetterDeterministic, allowlistFromContext, type LetterBuildInput } from './build';
import type { Profile } from '$lib/domain/profile';
import type { JobTarget } from '$lib/domain/application';

const profile: Profile = {
	id: 'p1',
	updatedAt: new Date().toISOString(),
	identity: {
		fullName: 'Jordan Example',
		email: 'jordan@example.com',
		headline: 'Platform Engineer',
		location: 'Boston, MA'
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
	education: [{ id: 'ed1', school: 'State University', degree: 'B.Sc. CS', details: [] }],
	skills: ['TypeScript', 'AWS', 'PostgreSQL'],
	languages: ['English', 'Portuguese'],
	links: [],
	rawSources: [],
	needsUserInput: []
};

const job: JobTarget = {
	source: 'paste',
	rawText: 'Senior Platform Engineer at Northwind',
	companyName: 'Northwind',
	jobTitle: 'Senior Platform Engineer',
	keywords: ['typescript', 'aws']
};

describe('buildLetterDeterministic', () => {
	it('gives the Brazilian formal letter a relevant proof paragraph from the original roles', () => {
		const letter = buildLetterDeterministic({
			profile: {
				...profile,
				skills: ['BigQuery', 'Looker'],
				experience: [
					{
						id: 'recent',
						title: 'Analista',
						company: 'Tenda Sul',
						bullets: ['Aumentou a adesão à pesquisa interna em 88%']
					},
					{
						id: 'data',
						title: 'Analista de Dados',
						company: 'Rota Azul',
						bullets: ['Montou um painel de entregas no BigQuery', 'Organizou os acessos da equipe']
					},
					{
						id: 'process',
						title: 'Analista de Processos',
						company: 'Estação Lima',
						bullets: [
							'Consolidou os relatórios de pedidos com Looker',
							'Reduziu o tempo de conferência em 24%'
						]
					}
				]
			},
			job: {
				source: 'paste',
				jobTitle: 'Analista de Logística',
				companyName: 'Porto Verde',
				rawText: 'Requisitos:\n- BigQuery\n- Snowflake\n\nDesejável:\n- Looker',
				keywords: ['BigQuery', 'Snowflake', 'Looker']
			},
			approvedFacts: [],
			lang: 'pt',
			templateId: 'br-formal'
		});
		expect(letter.paragraphs[1]).toBe(
			'Em Rota Azul, montei um painel de entregas no BigQuery. Em Estação Lima, reduzi o tempo de conferência em 24%.'
		);
		expect(letter.plainText).not.toMatch(/88%|Snowflake/);
	});

	it('uses profile and job without inventing employers', () => {
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [
				{
					id: 'f1',
					claim: 'Northwind builds mid-market SaaS analytics.',
					sourceType: 'user_notes',
					status: 'approved'
				}
			],
			lang: 'en'
		});
		expect(letter.templateId).toBe('harvard-mcs');
		expect(letter.plainText).toContain('Jordan Example');
		expect(letter.plainText).toContain('Northwind');
		expect(letter.plainText).toMatch(/Dear Hiring Team/i);
		expect(letter.plainText).toMatch(/PostgreSQL/i);
		expect(letter.html).toContain('doc-letter');
		expect(letter.html).toContain('doc-p');
		const allow = allowlistFromContext({
			profile,
			job,
			approvedFacts: [],
			lang: 'en'
		});
		expect(allow).toContain('Acme Cloud');
		expect(allow).not.toContain('Invented Corp');
	});

	it('follows Oxford traditional slots and salutation', () => {
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'oxford-traditional'
		});
		expect(letter.templateId).toBe('oxford-traditional');
		expect(letter.plainText).toMatch(/Dear Sir or Madam/i);
		expect(letter.plainText).toMatch(/wish to apply/i);
		expect(letter.plainText).toMatch(/Yours faithfully/i);
		expect(letter.plainText).toMatch(/studied/i);
		expect(letter.plainText).toMatch(/State University/i);
	});

	it('skips labeled Company/Role facts in the why-company opener', () => {
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [
				{
					id: 'f1',
					claim: 'Company: Northwind',
					sourceType: 'job_post',
					status: 'approved'
				},
				{
					id: 'f2',
					claim: 'Northwind builds mid-market SaaS analytics.',
					sourceType: 'user_notes',
					status: 'approved'
				}
			],
			lang: 'en'
		});
		expect(letter.plainText).toMatch(/What draws me to Northwind/i);
		expect(letter.plainText).toMatch(/mid-market SaaS/i);
		expect(letter.plainText).not.toMatch(/Company:\s*Northwind/i);
	});

	it('falls back without leaking Company: when only metadata facts exist', () => {
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [
				{
					id: 'f1',
					claim: 'Company: Northwind',
					sourceType: 'job_post',
					status: 'approved'
				},
				{
					id: 'f2',
					claim: 'Role: Senior Platform Engineer',
					sourceType: 'job_post',
					status: 'approved'
				}
			],
			lang: 'en'
		});
		expect(letter.plainText).not.toMatch(/Company:\s*/i);
		expect(letter.plainText).not.toMatch(/Role:\s*/i);
		expect(letter.plainText.match(/would welcome/gi)).toHaveLength(1);
	});

	it.each([
		{ lang: 'en', templateId: 'harvard-mcs', invitation: /would welcome/gi },
		{ lang: 'pt', templateId: 'br-formal', invitation: /fico à disposição/gi },
		{ lang: 'en', templateId: 'stanford-email', invitation: /would welcome/gi }
	] as const)(
		'uses only available material and one invitation in $templateId',
		({ lang, templateId, invitation }) => {
			const onlyEducation = { ...profile, experience: [] };
			const letter = buildLetterDeterministic({
				profile: onlyEducation,
				job,
				approvedFacts: [],
				lang,
				templateId
			});
			expect(letter.plainText).not.toMatch(/attached CV|CV em anexo|já faço/iu);
			expect(letter.plainText).toContain('State University');
			expect(letter.plainText.match(invitation)).toHaveLength(1);
		}
	);

	it.each([
		{ lang: 'en', templateId: 'harvard-mcs', inventedTitle: /as engineer/i },
		{ lang: 'pt', templateId: 'br-formal', inventedTitle: /como profissional/i }
	] as const)(
		'does not make up a missing title in $templateId',
		({ lang, templateId, inventedTitle }) => {
			const letter = buildLetterDeterministic({
				profile: {
					...profile,
					experience: [{ id: 'known-company', company: 'Acme Cloud', bullets: [] }]
				},
				job,
				approvedFacts: [],
				lang,
				templateId
			});
			expect(letter.plainText).not.toMatch(inventedTitle);
			expect(letter.plainText).toContain('Acme Cloud');
		}
	);

	it('keeps stanford-email model shorter', () => {
		const classic = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		const concise = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'stanford-email'
		});
		expect(concise.paragraphs.length).toBeLessThanOrEqual(classic.paragraphs.length);
		expect(concise.plainText).not.toMatch(/Education:/i);
	});

	it.each([
		{
			lang: 'en',
			title: 'Platform Engineer',
			requirement: 'Requirements:',
			unrelated: 'Organized the annual survey.',
			proof: 'Reduced PostgreSQL recovery time by 24%.',
			expected: 'At First Harbor, I reduced PostgreSQL recovery time by 24%.'
		},
		{
			lang: 'pt',
			title: 'Engenheiro de Plataforma',
			requirement: 'Requisitos:',
			unrelated: 'Organizou a pesquisa anual.',
			proof: 'Reduziu o tempo de recuperação do PostgreSQL em 24%.',
			expected: 'Em First Harbor, reduzi o tempo de recuperação do PostgreSQL em 24%.'
		}
	] as const)('uses one relevant, attributed accomplishment in Stanford Email ($lang)', (row) => {
		const input: LetterBuildInput = {
			profile: {
				...profile,
				experience: [
					{ id: 'latest', title: row.title, company: 'Second Harbor', bullets: [row.unrelated] },
					{ id: 'proof', title: row.title, company: 'First Harbor', bullets: [row.proof] }
				]
			},
			job: {
				...job,
				jobTitle: row.title,
				keywords: ['PostgreSQL', 'Redis'],
				rawText: `${row.requirement}
- PostgreSQL
- Redis`
			},
			approvedFacts: [],
			lang: row.lang,
			templateId: 'concise'
		};
		const letter = buildLetterDeterministic(input);
		expect(letter.templateId).toBe('stanford-email');
		expect(letter.paragraphs).toHaveLength(3);
		expect(letter.paragraphs[1]).toBe(row.expected);
		expect(letter.plainText).not.toMatch(/Second Harbor|Redis|annual survey|pesquisa anual/);

		// No borrowing from the job or switching to an unattributable/oversized accomplishment.
		input.profile.experience[1]!.bullets = [
			row.proof + ' ' + 'context '.repeat(32),
			'Developed by a partner using PostgreSQL.'
		];
		input.profile.experience.push({
			id: 'unknown',
			title: row.title,
			company: '',
			bullets: [row.proof]
		});
		const fallback = buildLetterDeterministic(input);
		expect(fallback.paragraphs[1]).toContain('Second Harbor');
		expect(fallback.plainText).not.toContain('24%');
	});

	it('omits third-person résumé summary from letter body', () => {
		const letter = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'stanford-career'
		});
		expect(letter.plainText).not.toMatch(/Builds reliable data platforms/i);
	});

	it('keeps proof to at most two accomplishment sentences', () => {
		const heavy: Profile = {
			...profile,
			experience: [
				{
					id: 'e1',
					title: 'Engineer',
					company: 'Acme',
					bullets: ['Alpha win.', 'Beta win.', 'Gamma win.', 'Delta win.']
				}
			]
		};
		const letter = buildLetterDeterministic({
			profile: heavy,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		expect(letter.plainText).toMatch(/Alpha win/);
		expect(letter.plainText).toMatch(/Beta win/);
		expect(letter.plainText).not.toMatch(/Gamma win/);
		expect(letter.plainText).not.toMatch(/Delta win/);
	});

	it('introduces the actual role before each accomplishment', () => {
		const letter = buildLetterDeterministic({
			profile: {
				...profile,
				experience: [
					{
						id: 'delivery',
						title: 'Delivery Analyst',
						company: 'Olive Dispatch',
						start: '2024',
						end: '2025',
						bullets: ['Reconciled 18 shipment records each week']
					},
					{
						id: 'reporting',
						title: 'Reporting Apprentice',
						company: 'Willow Metrics',
						start: '2022',
						end: '2023',
						bullets: ['Built Metabase dashboards for the order desk']
					}
				]
			},
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		expect(letter.paragraphs).toHaveLength(3);
		expect(letter.paragraphs[1]).toBe(
			'I have worked as Delivery Analyst at Olive Dispatch (2024 – 2025). Reconciled 18 shipment records each week. I have worked as Reporting Apprentice at Willow Metrics (2022 – 2023). Built Metabase dashboards for the order desk.'
		);
	});

	it('does not imply a known employer owns evidence from an unidentified entry', () => {
		const letter = buildLetterDeterministic({
			profile: {
				...profile,
				experience: [
					{ id: 'named', company: 'Named Employer', bullets: [] },
					{ id: 'unidentified', bullets: ['Reduced inventory discrepancies by 37%'] }
				]
			},
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		expect(letter.plainText).toContain('Named Employer');
		expect(letter.plainText).not.toContain('37%');
	});

	it('uses PT candidate fallback when name is missing', () => {
		const letter = buildLetterDeterministic({
			profile: {
				...profile,
				identity: { ...profile.identity, fullName: '' }
			},
			job,
			approvedFacts: [],
			lang: 'pt'
		});
		expect(letter.plainText).toMatch(/Candidato/);
		expect(letter.plainText).not.toMatch(/\bCandidate\b/);
	});
});
