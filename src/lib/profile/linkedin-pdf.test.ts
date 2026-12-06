import { describe, expect, it } from 'vitest';
import { looksLikeLinkedInPdf, parseLinkedInPdf } from './linkedin-pdf';
import { structureUploadedProfile } from './structure-upload';

const EN_EXPORT = `
Contact
www.linkedin.com/in/jordan-example (LinkedIn)
jordan@example.com

Top Skills
TypeScript
PostgreSQL
AWS

Languages
English (Native or Bilingual)
Portuguese (Professional Working)

Jordan Example
Platform Engineer
Boston, Massachusetts, United States

Summary
Builds reliable data platforms on AWS.

Experience
Acme Cloud
Platform Engineer
January 2022 - Present (4 years 3 months)
Boston, Massachusetts, United States
Led the PostgreSQL 15 to 17 upgrade with no downtime.
Authored the Step Functions release pipeline.

Northwind Labs
Software Engineer
March 2019 - December 2021 (2 years 9 months)
Cambridge, Massachusetts, United States
Shipped billing APIs for enterprise customers.

Education
State University
Bachelor of Science, Computer Science
2014 - 2018

Page 1 of 1
`;

const PT_EXPORT = `
Contato
www.linkedin.com/in/ana-exemplo (LinkedIn)
ana@example.com

Principais competências
TypeScript
Node.js

Idiomas
Português (Nativo ou bilíngue)
Inglês (Profissional)

Ana Exemplo
Engenheira de Software
Campinas, São Paulo, Brasil

Resumo
Engenheira de software com foco em plataformas.

Experiência
Empresa Exemplo
Engenheira de Software
junho de 2023 - o momento (2 anos 4 meses)
Campinas, São Paulo, Brasil
Desenvolveu um pipeline de exportação com AWS Lambda.

Formação acadêmica
Universidade Exemplo
Pós-graduação Lato Sensu, Engenharia de Software
2022 - 2023
`;

const GENERAL_CV = `
Jordan Example
Platform Engineer
Boston, MA · jordan@example.com
https://linkedin.com/in/jordan

Experience
Platform Engineer | Acme Cloud
Jan 2022 – Present
- Led a database upgrade

Skills
TypeScript, AWS
`;

describe('LinkedIn PDF export', () => {
	it('keeps adjacent certification titles distinct and maps only labelled metadata', () => {
		const text = EN_EXPORT.replace(
			'Top Skills',
			`Certifications
Example Cloud Associate
Example Database Specialist
Issuing organization: Example Institute
Issued: February 2023
Expires: 2027

Top Skills`
		);
		expect(parseLinkedInPdf(text, 'certifications.pdf')?.certifications).toEqual([
			'Example Cloud Associate',
			expect.objectContaining({
				name: 'Example Database Specialist',
				issuer: 'Example Institute',
				issued: 'February 2023',
				expires: '2027'
			})
		]);
	});
	it('recognizes the export and leaves a general CV alone', () => {
		expect(looksLikeLinkedInPdf(EN_EXPORT)).toBe(true);
		expect(looksLikeLinkedInPdf(PT_EXPORT)).toBe(true);
		expect(looksLikeLinkedInPdf(GENERAL_CV)).toBe(false);
		expect(parseLinkedInPdf(GENERAL_CV, 'cv.pdf')).toBeNull();
	});

	it('keeps an English employer group together without borrowing the next employer', () => {
		const text = EN_EXPORT.replace(
			'Acme Cloud\nPlatform Engineer',
			'Acme Cloud\n4 years 3 months\nPlatform Engineer'
		)
			.replace(
				'Northwind Labs\nSoftware Engineer',
				[
					'Release Engineer',
					'January 2020 - December 2021 (2 years)',
					'- Stabilized weekly releases',
					'Northwind Labs',
					'Software Engineer'
				].join('\n')
			)
			.replace(
				'March 2019 - December 2021 (2 years 9 months)',
				'March 2018 - December 2019 (1 year 10 months)'
			);
		const roles = parseLinkedInPdf(text, 'synthetic.pdf')?.experience;
		expect(roles).toEqual([
			expect.objectContaining({
				company: 'Acme Cloud',
				title: 'Platform Engineer',
				start: 'January 2022',
				end: 'Present',
				bullets: [
					'Led the PostgreSQL 15 to 17 upgrade with no downtime.',
					'Authored the Step Functions release pipeline.'
				]
			}),
			expect.objectContaining({
				company: 'Acme Cloud',
				title: 'Release Engineer',
				start: 'January 2020',
				end: 'December 2021',
				bullets: ['Stabilized weekly releases']
			}),
			expect.objectContaining({ company: 'Northwind Labs', title: 'Software Engineer' })
		]);
	});

	it('does not turn Portuguese month-only employer tenure into a company or date', () => {
		const text = PT_EXPORT.replace(
			'Empresa Exemplo\nEngenheira de Software',
			'Empresa Exemplo\n1 mês\nEngenheira de Software'
		).replace('junho de 2023 - o momento (2 anos 4 meses)', 'junho de 2023 - o momento (1 mês)');
		expect(parseLinkedInPdf(text, 'synthetic.pdf')?.experience).toEqual([
			expect.objectContaining({
				title: 'Engenheira de Software',
				company: 'Empresa Exemplo',
				start: 'junho de 2023',
				end: 'o momento',
				bullets: ['Desenvolveu um pipeline de exportação com AWS Lambda.']
			})
		]);
	});

	it('maps an English export onto profile fields', () => {
		const profile = parseLinkedInPdf(EN_EXPORT, 'jordan.pdf');
		expect(profile?.identity.fullName).toBe('Jordan Example');
		expect(profile?.identity.headline).toBe('Platform Engineer');
		expect(profile?.identity.location).toMatch(/Boston/);
		expect(profile?.identity.email).toBe('jordan@example.com');
		expect(profile?.links[0]).toMatch(/linkedin\.com\/in\/jordan-example/);
		expect(profile?.summary).toMatch(/data platforms/);
		expect(profile?.skills).toEqual(['TypeScript', 'PostgreSQL', 'AWS']);
		expect(profile?.languages).toEqual([
			'English (Native or Bilingual)',
			'Portuguese (Professional Working)'
		]);
		expect(profile?.experience).toHaveLength(2);
		expect(profile?.experience[0]).toMatchObject({
			company: 'Acme Cloud',
			title: 'Platform Engineer',
			start: 'January 2022',
			end: 'Present'
		});
		expect(profile?.experience[0]?.bullets.join(' ')).toMatch(/PostgreSQL/);
		expect(profile?.experience[0]?.bullets.join(' ')).not.toMatch(/Northwind/);
		expect(profile?.experience[1]?.company).toBe('Northwind Labs');
		expect(profile?.education[0]).toMatchObject({
			school: 'State University',
			degree: 'Bachelor of Science, Computer Science',
			start: '2014',
			end: '2018'
		});
		expect(profile?.rawSources[0]?.label).toBe('LinkedIn PDF · jordan.pdf');
	});

	it('maps a Portuguese export onto profile fields', () => {
		const profile = parseLinkedInPdf(PT_EXPORT, 'ana.pdf');
		expect(profile?.identity.fullName).toBe('Ana Exemplo');
		expect(profile?.identity.headline).toBe('Engenheira de Software');
		expect(profile?.experience[0]).toMatchObject({
			company: 'Empresa Exemplo',
			title: 'Engenheira de Software',
			start: 'junho de 2023',
			end: 'o momento'
		});
		expect(profile?.experience[0]?.location).toMatch(/Campinas/);
		expect(profile?.education[0]?.school).toBe('Universidade Exemplo');
		expect(profile?.skills).toEqual(['TypeScript', 'Node.js']);
		expect(profile?.languages).toEqual(['Português (Nativo ou bilíngue)', 'Inglês (Profissional)']);
	});
});

describe('structureUploadedProfile', () => {
	it('uses the LinkedIn parser for an export uploaded on either source', () => {
		for (const source of ['cv', 'linkedin'] as const) {
			const result = structureUploadedProfile(EN_EXPORT, {
				filename: 'export.pdf',
				kind: 'pdf',
				source
			});
			expect(result.parser).toBe('linkedin-pdf');
			expect(result.profile.experience[0]?.company).toBe('Acme Cloud');
			expect(result.profile.rawSources[0]?.label).toBe('LinkedIn PDF · export.pdf');
		}
	});

	it('keeps a general CV on the CV parser and labels a non-export on the LinkedIn source', () => {
		const cv = structureUploadedProfile(GENERAL_CV, {
			filename: 'cv.pdf',
			kind: 'pdf',
			source: 'cv'
		});
		expect(cv.parser).toBe('cv');
		expect(cv.profile.rawSources[0]?.label).toBe('cv.pdf');

		const fallback = structureUploadedProfile(GENERAL_CV, {
			filename: 'notes.pdf',
			kind: 'pdf',
			source: 'linkedin'
		});
		expect(fallback.parser).toBe('cv');
		expect(fallback.profile.rawSources[0]?.label).toBe('LinkedIn · notes.pdf');
	});
});
