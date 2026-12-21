import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { CURATED_TEMPLATES } from '$lib/domain/template';
import { downloadCvPdf, layoutCvHtml } from '$lib/export/pdf';
import { downloadCvDocx } from './export';
import { fitCvDraft } from './fit-length';
import { containsCvTerm } from './keywords';
import { buildCvHtml } from './build';

describe('CV length and evidence', () => {
	const profile = emptyProfile({
		identity: { fullName: 'Alex Example', location: 'Portland, OR' },
		experience: Array.from({ length: 7 }, (_, i) => ({
			id: `role-${i}`,
			company: `Studio ${i}`,
			title: 'Developer',
			start: '2020',
			bullets: [
				i === 0
					? 'Built the TypeScript API and reduced response time by 25%.'
					: 'Supported production tools.',
				...Array.from(
					{ length: 9 },
					(_, j) =>
						`Maintained existing dashboards, reviewed operational requests, and collaborated with other teams on reporting needs for service area ${j}.`
				)
			]
		})),
		education: [{ id: 'education', school: 'Example College', degree: 'Engineering', details: [] }],
		skills: [...Array.from({ length: 48 }, (_, i) => `Toolset ${i}`), 'TypeScript'],
		languages: ['English (C1)'],
		links: ['https://example.org/alex'],
		certifications: [{ id: 'cert', name: 'Example Cloud Credential' }]
	});

	it.each(CURATED_TEMPLATES.filter(({ kind }) => kind === 'curated'))(
		'keeps role ownership and renders $name within two pages',
		async (template) => {
			const job = {
				source: 'paste',
				rawText: 'Requirements: TypeScript',
				keywords: ['TypeScript']
			} as const;
			const input = { template, profile, job: { ...job, keywords: [...job.keywords] } };
			const original = buildCvHtml(input);
			expect((await layoutCvHtml(original)).pages.length).toBeGreaterThan(2);
			const fitted = await fitCvDraft(input);
			expect((await layoutCvHtml(fitted.html)).pages.length).toBeLessThanOrEqual(2);
			expect(fitted.html).toMatch(/Studio 0[\s\S]*Built the TypeScript API[\s\S]*Studio 1/);
			expect(fitted.html).toContain('Studio 6');
			expect(fitted.html).toContain('Example College');
			expect(fitted.html).not.toContain('Toolset 47');
			expect(profile.skills).toHaveLength(49);
			expect(profile.experience[0]?.bullets).toHaveLength(10);
			if (template.id === 'europass') {
				expect(fitted.html).toContain('English (C1)');
				expect(fitted.html).toContain('Example Cloud Credential');
			}
			if (template.id === 'harvard-college' || template.id === 'stanford-career')
				expect(fitted.html).toContain('https://example.org/alex');
		}
	);

	it.each([
		{ label: 'spare room', overflows: false },
		{ label: 'no spare room', overflows: true }
	])('preserves an extra role-owned outcome only with $label', async ({ overflows }) => {
		const template = CURATED_TEMPLATES.find(({ id }) => id === 'br-estrategico')!;
		const first = 'Reduzi o tempo de espera do PostgreSQL em 14 minutos no ambiente de testes.';
		const second =
			'Aumentei a cobertura de relatórios em 26% no projeto piloto.' +
			(overflows
				? ' Mantive os relatórios operacionais de monitoramento e revisão.'.repeat(120)
				: '');
		const profile = emptyProfile({
			identity: { fullName: 'Alex Example' },
			experience: Array.from({ length: 12 }, (_, i) => ({
				id: `role-${i}`,
				company: `Local ${i}`,
				title: 'Desenvolvedor',
				start: '2020',
				end: '2022',
				bullets: [
					...(i === 1 ? [first, second] : []),
					...Array.from(
						{ length: 8 },
						(_, j) =>
							`Apoiei operações na área ${j}. ` +
							'Cuidei dos registros e da documentação da equipe. '.repeat(4)
					)
				]
			})),
			skills: ['PostgreSQL', ...Array.from({ length: 30 }, (_, i) => `Ferramenta ${i}`)]
		});
		const job = {
			source: 'paste' as const,
			rawText: 'Requisitos: PostgreSQL',
			keywords: ['PostgreSQL']
		};
		const fitted = await fitCvDraft({ template, profile, job, lang: 'pt' });
		expect((await layoutCvHtml(fitted.html)).pages.length).toBe(2);
		expect(fitted.input.profile.skills).toHaveLength(8);
		expect(fitted.input.profile.experience.map(({ id }) => id)).toEqual(
			profile.experience.map(({ id }) => id)
		);
		expect(fitted.input.profile.experience[1]?.bullets).toEqual(
			overflows ? [first] : [first, second]
		);
		expect(
			fitted.input.profile.experience.filter(({ bullets }) => bullets.includes(second))
		).toHaveLength(overflows ? 0 : 1);
		expect(profile.experience[1]?.bullets).toHaveLength(10);
	});

	it('blocks PDF and DOCX export instead of truncating an over-limit edited draft', async () => {
		const html = '<h1>Candidate</h1>' + '<p>This is an existing CV paragraph.</p>'.repeat(170);
		await expect(downloadCvPdf({ html, filename: 'overflow' })).rejects.toMatchObject({
			name: 'CvPageLimitError'
		});
		await expect(downloadCvDocx({ html, filename: 'overflow' })).rejects.toMatchObject({
			name: 'CvPageLimitError'
		});
	});

	it('does not confuse Java with JavaScript or C with C++', () => {
		expect(containsCvTerm('JavaScript, C++', 'Java')).toBe(false);
		expect(containsCvTerm('JavaScript, C++', 'C')).toBe(false);
		expect(containsCvTerm('Skill: C++.', 'C++')).toBe(true);
		expect(containsCvTerm('Used GitHub Actions.', 'github actions')).toBe(true);
	});
});
