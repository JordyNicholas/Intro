import { describe, expect, it } from 'vitest';
import { structureProfileFromText } from './structure';

const SAMPLE = `
Jordan Example
Platform Engineer
Boston, MA · jordan@example.com · +1 (555) 010-0000
https://linkedin.com/in/jordan

Summary
Builds reliable data platforms on AWS.

Experience
Platform Engineer | Acme Cloud
Jan 2022 – Present
- Led PostgreSQL 15 to 17 upgrade
- Authored Step Functions release pipeline

Education
B.Sc. Computer Science
State University
2018 – 2021

Skills
TypeScript, AWS, PostgreSQL, Step Functions

Languages
English, Portuguese
`;

const PT_CV = `
Maria Exemplo
Engenheira de Software Pleno
+55 00 55500-0199 · maria.exemplo@example.com · Campinas, São Paulo, Brasil
linkedin.com/in/maria-exemplo · github.com/maria-exemplo
RESUMO
Engenheira de Software orientada a resultados, com formação em Engenharia da Computação.
COMPETÊNCIAS TÉCNICAS
Tecnologias TypeScript, JavaScript, Node.js, React, AWS SDK
Bancos de Dados PostgreSQL, DynamoDB
EXPERIÊNCIA PROFISSIONAL
Empresa Exemplo jan/2023 – Atual
Engenheira de Software
Campinas, SP
Desenvolveu um pipeline seguro de exportação de dados com AWS Lambda.
Tecnologias: TypeScript, Node.js
Labs Exemplo Ltda. mar/2020 – dez/2022
Desenvolvedora Pleno
Campinas, São Paulo, Brasil
Arquitetou e manteve aplicações cloud distribuídas.
FORMAÇÃO ACADÊMICA
Pós-graduação Lato Sensu, Engenharia de Software – Universidade Exemplo (2022 – 2023)
Bacharelado, Engenharia da Computação – Instituto Exemplo / Centro Universitário de Exemplo
(2016 – 2020)
Curso de Inglês C1 – Colégio Exemplo (2021)
Técnico em Informática – Escola Técnica de Exemplo (2014 – 2015)
CERTIFICAÇÕES
Certified Cloud Foundations – Example Cloud (2022)
Trilha de Computação Aplicada – Plataforma Exemplo (2023)
`;

describe('structureProfileFromText', () => {
	it('extracts identity and sections from paste', () => {
		const profile = structureProfileFromText(SAMPLE, {
			source: { kind: 'paste', label: 'sample' }
		});

		expect(profile.identity.fullName).toBe('Jordan Example');
		expect(profile.identity.email).toMatch(/jordan@example.com/i);
		expect(profile.experience.length).toBeGreaterThan(0);
		expect(profile.experience[0]?.bullets.some((b) => /PostgreSQL/i.test(b))).toBe(true);
		expect(profile.skills.some((s) => /TypeScript/i.test(s))).toBe(true);
		expect(profile.rawSources[0]?.kind).toBe('paste');
	});

	it('keeps curated education, leadership, and skills headings out of work experience', () => {
		const profile = structureProfileFromText(
			[
				'Jordan Example',
				'Work Experience',
				'Cedar Cooperative 2022 – 2025',
				'Operations Analyst',
				'- Reconciled weekly invoices',
				'Education and Training:',
				'Example College 2018 – 2021',
				'Positions of Responsibility',
				'Volunteer Treasurer 2020 – 2021',
				'Language Skills',
				'English',
				'Personal Skills',
				'SQL · Tableau'
			].join('\n'),
			{ source: { kind: 'pdf', label: 'synthetic.pdf' }, trackCvSectionOrder: true }
		);
		expect(profile.experience).toHaveLength(1);
		expect(profile.experience[0]).toMatchObject({
			company: 'Cedar Cooperative',
			title: 'Operations Analyst',
			bullets: ['Reconciled weekly invoices']
		});
		expect(profile.education).toEqual([expect.objectContaining({ school: 'Example College' })]);
		expect(profile.languages).toEqual(['English']);
		expect(profile.skills).toEqual(['SQL', 'Tableau']);
		expect(profile.rawSources[0]?.cvSectionOrder).toEqual([
			'experience',
			'education',
			'languages',
			'skills'
		]);
	});

	it('flags missing experience when absent', () => {
		const profile = structureProfileFromText('Only a name\nAlex\nalex@test.com', {
			source: { kind: 'paste', label: 'thin' }
		});
		expect(profile.needsUserInput).toContain('experience');
	});

	it('parses Portuguese CV sections, phone, education, and links', () => {
		const profile = structureProfileFromText(PT_CV, {
			source: { kind: 'pdf', label: 'sample-cv-pt-br.pdf' }
		});

		expect(profile.identity.fullName).toMatch(/Maria Exemplo/i);
		expect(profile.identity.email).toMatch(/maria\.exemplo@example.com/i);
		expect(profile.identity.phone).toMatch(/55500/);
		expect(profile.identity.phone).not.toMatch(/^5500$/);
		expect(profile.identity.location).toMatch(/Campinas/i);
		expect(profile.summary).toMatch(/Engenheira de Software/i);
		expect(profile.experience.length).toBeGreaterThanOrEqual(2);
		expect(profile.experience[0]?.company).toMatch(/Empresa Exemplo/i);
		expect(profile.experience[0]?.title).toMatch(/Engenheira de Software/i);
		expect(profile.education.length).toBeGreaterThanOrEqual(3);
		expect(profile.education.some((e) => /Universidade Exemplo/i.test(e.school ?? ''))).toBe(true);
		expect(profile.education.every((e) => !(e.school ?? '').endsWith('('))).toBe(true);
		expect(profile.links.some((l) => /linkedin\.com\/in\/maria-exemplo/i.test(l))).toBe(true);
		expect(profile.links.some((l) => /github\.com\/maria-exemplo/i.test(l))).toBe(true);
		expect(
			profile.certifications?.some((c) =>
				/Certified Cloud Foundations/i.test(typeof c === 'string' ? c : c.name)
			)
		).toBe(true);
		expect(profile.skills.some((s) => /TypeScript/i.test(s))).toBe(true);
		expect(profile.skills.some((s) => /^Tecnologias:/i.test(s))).toBe(true);
		expect(profile.skills.some((s) => s === 'Tecnologias TypeScript')).toBe(false);
		expect(profile.skills.some((s) => /^Bancos de Dados:/i.test(s))).toBe(true);
	});

	it('keeps parenthetical skill groups together and does not glue a category header', () => {
		const profile = structureProfileFromText(
			`
Skills
Tecnologias
TypeScript, JavaScript
AWS (Lambda, API Gateway, CloudFormation)
SonarQube
Metodologias
Agile
`,
			{ source: { kind: 'paste', label: 'skills' } }
		);
		expect(profile.skills.some((s) => /^Tecnologias:\s*TypeScript, JavaScript$/i.test(s))).toBe(
			true
		);
		expect(profile.skills).toContain('AWS (Lambda, API Gateway, CloudFormation)');
		expect(profile.skills.some((s) => /SonarQube Metodologias/.test(s))).toBe(false);
		expect(profile.skills.some((s) => /^Metodologias:\s*Agile$/i.test(s))).toBe(true);
	});

	it('rejoins soft-wrapped experience bullets from PDF-style paste', () => {
		const profile = structureProfileFromText(
			`
Experience
Platform Engineer | Acme Cloud
Jan 2022 – Present
- Built a secure data export pipeline with AWS
Lambda and Step Functions for billing.
- Separate accomplishment with clear end.
`,
			{ source: { kind: 'paste', label: 'wrap' } }
		);
		const bullets = profile.experience[0]?.bullets ?? [];
		expect(bullets.some((b) => /Lambda and Step Functions/i.test(b))).toBe(true);
		expect(bullets.some((b) => /^Lambda\b/i.test(b))).toBe(false);
		expect(bullets.filter((b) => /Separate accomplishment/i.test(b)).length).toBe(1);
	});
});

describe('CV header geography', () => {
	it.each([
		['Backend: TypeScript, Node.js, AWS Serverless, PostgreSQL', 'Serra, ES, Brazil'],
		['Backend: TypeScript, Node.js, AWS Serverless, PostgreSQL', 'Serra, Espírito Santo, Brasil'],
		['React, TypeScript, PostgreSQL', 'Lisbon, Portugal']
	])('selects the contact location rather than a headline stack (%s)', (stack, location) => {
		const headline = `Software Engineer | ${stack} | Applied AI`;
		const profile = structureProfileFromText(
			`Alex Example\n${headline}\nalex@example.com | github.com/example\n${location} · Remote | English C1\nSummary\nBuilds reliable data services.`,
			{ source: { kind: 'pdf', label: 'synthetic.pdf' } }
		);
		expect(profile.identity).toMatchObject({ headline, location });
	});

	it('does not turn a headline stack into a guessed location without a city', () => {
		const profile = structureProfileFromText(
			'Alex Example\nSoftware Engineer | React, TypeScript, PostgreSQL\nalex@example.com\nSummary\nBuilds reliable data services.',
			{ source: { kind: 'pdf', label: 'synthetic.pdf' } }
		);
		expect(profile.identity.location).toBeUndefined();
	});

	it('keeps a city and state in the second header line without a headline', () => {
		const profile = structureProfileFromText(
			'Alex Example\nBoston, MA | alex@example.com\nSummary\nBuilds reliable data services.',
			{ source: { kind: 'pdf', label: 'synthetic.pdf' } }
		);
		expect(profile.identity.location).toBe('Boston, MA');
	});
});

it('maps explicitly labeled certification metadata without guessing ambiguous records', () => {
	const profile = structureProfileFromText(
		'Example Name\nCertifications\nCloud Operations\nIssuer: Example Institute\nIssued: March 2024\nExpires: March 2027\nBare credential\nAnother credential\nIssuer: One\nIssuer: Two\nIssued: Unknown\nOther Credential | Example | 2022',
		{ source: { kind: 'paste', label: 'Fixture' } }
	);
	expect(profile.certifications).toEqual([
		expect.objectContaining({
			name: 'Cloud Operations',
			issuer: 'Example Institute',
			issued: 'March 2024',
			expires: 'March 2027'
		}),
		'Bare credential',
		'Another credential',
		'Issuer: One',
		'Issuer: Two',
		'Issued: Unknown',
		expect.objectContaining({ name: 'Other Credential', issuer: 'Example', issued: '2022' })
	]);
});
