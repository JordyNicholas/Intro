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
+55 11 91234-5678 · maria.exemplo@example.com · Campinas, São Paulo, Brasil
linkedin.com/in/maria-exemplo · github.com/maria-exemplo
RESUMO
Engenheira de Software orientada a resultados, com formação em Engenharia da Computação.
COMPETÊNCIAS TÉCNICAS
Tecnologias TypeScript, JavaScript, Node.js, React, AWS SDK
Bancos de Dados PostgreSQL, DynamoDB
EXPERIÊNCIA PROFISSIONAL
Northwind Labs jun/2026 – Atual
Junior Associate – Engineering
Campinas, SP
Desenvolveu um pipeline seguro de exportação de dados com AWS Lambda.
Tecnologias: TypeScript, Node.js
Acme Cloud set/2025 – jun/2026
Software Development Specialist
Campinas, São Paulo, Brasil
Arquitetou e manteve aplicações cloud distribuídas.
FORMAÇÃO ACADÊMICA
Pós-graduação Lato Sensu, Engenharia de Software – Example University (2024 – 2025)
Bacharelado, Engenharia da Computação – Instituto Exemplo / Centro Universitário de Exemplo
(2019 – 2023)
General Standard Course (C1 English) – Example College, Liverpool (2023)
Técnico em Informática – Escola Técnica de Exemplo (2015 – 2016)
CERTIFICAÇÕES
AWS Certified Cloud Practitioner – AWS (2024)
Gen AI Training Path – Coursera, em colaboração com Google e Amazon (2025)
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
		expect(profile.identity.phone).toMatch(/91234/);
		expect(profile.identity.phone).not.toMatch(/^1234$/);
		expect(profile.identity.location).toMatch(/Campinas/i);
		expect(profile.summary).toMatch(/Engenheira de Software/i);
		expect(profile.experience.length).toBeGreaterThanOrEqual(2);
		expect(profile.experience[0]?.company).toMatch(/Northwind Labs/i);
		expect(profile.experience[0]?.title).toMatch(/Junior Associate/i);
		expect(profile.education.length).toBeGreaterThanOrEqual(3);
		expect(profile.education.some((e) => /Example University/i.test(e.school ?? ''))).toBe(true);
		expect(profile.education.every((e) => !(e.school ?? '').endsWith('('))).toBe(true);
		expect(profile.links.some((l) => /linkedin\.com\/in\/maria-exemplo/i.test(l))).toBe(true);
		expect(profile.links.some((l) => /github\.com\/maria-exemplo/i.test(l))).toBe(true);
		expect(profile.certifications?.some((c) => /AWS Certified Cloud Practitioner/i.test(c))).toBe(
			true
		);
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
