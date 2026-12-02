import { describe, expect, it } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { getTemplate } from '$lib/domain/template';
import { tailorCv } from '$lib/cv/tailor';
import { coverMustHave } from '$lib/job/requirement-coverage';
import { contentHasNeedle } from './checks';
import { tailorLetter } from '$lib/letter/tailor';
import { buildLetterDeterministic } from '$lib/letter/build';

const briefing: CompanyBriefing = {
	summary: 'Acme Cloud builds APIs for operators who care about uptime.',
	themes: ['APIs', 'uptime'],
	via: 'deterministic',
	updatedAt: '2026-03-01T12:00:00.000Z',
	lang: 'en'
};

function providerReturning(payload: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(_req: CompleteJsonInput) {
			return payload as T;
		}
	};
}

function baseProfile(
	overrides: Parameters<typeof emptyProfile>[0] = {}
): ReturnType<typeof emptyProfile> {
	return emptyProfile({
		identity: {
			fullName: 'Jordan Example',
			headline: 'Platform Engineer',
			email: 'jordan.example@example.com'
		},
		experience: [
			{
				id: 'e1',
				title: 'Platform Engineer',
				company: 'Acme Cloud',
				start: '2022',
				end: 'Present',
				bullets: ['Implemented partner integrations']
			}
		],
		education: [{ id: 'ed1', school: 'State University', degree: 'B.Sc. CS', details: [] }],
		skills: ['TypeScript', 'PostgreSQL'],
		...overrides
	});
}

const groundedCv = {
	headerLines: ['Jordan Example', 'Platform Engineer'],
	sections: [
		{ id: 'education', title: 'Education', content: 'B.Sc. CS · State University' },
		{
			id: 'experience',
			title: 'Experience',
			content: [
				'Platform Engineer · Acme Cloud',
				'2022 – Present',
				'- Implemented partner integrations'
			].join('\n')
		},
		{ id: 'skills', title: 'Skills', content: 'TypeScript\nPostgreSQL' }
	]
};

describe('F1 grounding fixtures', () => {
	for (const fixture of [
		{
			lang: 'en',
			templateId: 'harvard-college',
			title: 'Platform Engineer',
			original: 'Shipped the billing API',
			rewrite: 'Shipped the API for billing'
		},
		{
			lang: 'pt',
			templateId: 'br-estrategico',
			title: 'Engenheira de Plataforma',
			original: 'Desenvolveu a API de faturamento',
			rewrite: 'Desenvolveu a API para faturamento'
		}
	] as const) {
		it.fails(
			`retains the candidate's accomplishment when rejecting a faithful CV rewrite (${fixture.lang})`,
			async () => {
				const role =
					fixture.lang === 'en' ? `${fixture.title} · Acme Cloud` : `Acme Cloud\n${fixture.title}`;
				const profile = baseProfile({
					experience: [
						{
							id: 'e1',
							company: 'Acme Cloud',
							title: fixture.title,
							start: '2020',
							end: '2024',
							bullets: [fixture.original]
						}
					]
				});
				const result = await tailorCv(
					{
						profile,
						template: getTemplate(fixture.templateId),
						lang: fixture.lang,
						companyBriefing: { ...briefing, lang: fixture.lang }
					},
					providerReturning({
						headerLines: [profile.identity.fullName],
						sections: [
							{
								id: 'experience',
								content: `${role}\n2020 – 2024\n- ${fixture.rewrite}`,
								claims: [{ text: fixture.rewrite, supported: true, sourceRef: 'experience[0]' }]
							}
						]
					})
				);
				expect(
					result.html.includes(fixture.original) || result.html.includes(fixture.rewrite)
				).toBe(true);
			}
		);
	}

	it('a) C-level does not ship as C without history; C firmware is a sibling, not C-level', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText:
				'Staff Engineer\nHarbor Systems\n\nRequirements:\n- Experience presenting to C-level executives\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Staff Engineer',
			keywords: []
		};
		const leaked = {
			...groundedCv,
			sections: groundedCv.sections.map((section) =>
				section.id === 'skills' ? { ...section, content: 'TypeScript\nC' } : section
			)
		};
		const result = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning(leaked)
		);
		expect(result.html).not.toMatch(/\bC\b/);
		expect(contentHasNeedle(result.sections, 'C-level')).toBe(false);
		expect(
			coverMustHave(
				{ mustHave: ['Experience presenting to C-level executives'] },
				baseProfile({ skills: ['C (embedded firmware)'] })
			)[0]?.status
		).toBe('gap');
		expect(
			coverMustHave({ mustHave: ['C'] }, baseProfile({ skills: ['C (embedded firmware)'] }))[0]
				?.status
		).toBe('covered');
	});

	it('b) node of the graph does not ship as Node.js; a Node.js 20 sibling is covered', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText:
				'Platform Engineer\nHarbor Systems\n\nRequirements:\n- Walked each node of the graph\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Platform Engineer',
			keywords: []
		};
		const leaked = {
			...groundedCv,
			sections: groundedCv.sections.map((section) =>
				section.id === 'skills' ? { ...section, content: 'TypeScript\nNode.js' } : section
			)
		};
		const result = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning(leaked)
		);
		expect(result.html).not.toMatch(/Node\.js/i);
		expect(result.sections.some((section) => /node\.js/i.test(section.content))).toBe(false);
		expect(
			coverMustHave(
				{ mustHave: ['Node.js 20'] },
				baseProfile({
					experience: [
						{
							id: 'e1',
							title: 'Platform Engineer',
							company: 'Acme Cloud',
							bullets: ['Walked each node of the graph']
						}
					]
				})
			)[0]?.status
		).toBe('gap');
		expect(
			coverMustHave(
				{ mustHave: ['Node.js 20'] },
				baseProfile({ skills: ['Node.js 20 / Express'] })
			)[0]?.status
		).toBe('covered');
	});

	it('c) R&D does not become P&D without history; a P&D sibling is covered', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText: 'Research Engineer\nHarbor Systems\n\nRequirements:\n- R&D\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Research Engineer',
			keywords: []
		};
		const leaked = {
			...groundedCv,
			sections: groundedCv.sections.map((section) =>
				section.id === 'skills' ? { ...section, content: 'TypeScript\nPostgreSQL\nP&D' } : section
			)
		};
		const result = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning(leaked)
		);
		expect(result.html).not.toMatch(/P&D|R&D/i);
		expect(result.status.warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
		expect(
			coverMustHave({ mustHave: ['R&D'] }, baseProfile({ skills: ['TypeScript', 'P&D'] }))[0]
				?.status
		).toBe('covered');
	});

	it('d) go-to-market does not become GTM without history; a sibling phrase is covered', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText: 'Product Manager\nHarbor Systems\n\nRequirements:\n- go-to-market\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Product Manager',
			keywords: []
		};
		const leaked = {
			...groundedCv,
			sections: groundedCv.sections.map((section) =>
				section.id === 'skills' ? { ...section, content: 'TypeScript\nGTM' } : section
			)
		};
		const result = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning(leaked)
		);
		expect(result.html).not.toMatch(/\bGTM\b/i);
		expect(result.sections.some((section) => /\bGTM\b/i.test(section.content))).toBe(false);
		expect(
			coverMustHave(
				{ mustHave: ['go-to-market'] },
				baseProfile({
					experience: [
						{
							id: 'e1',
							title: 'Platform Engineer',
							company: 'Acme Cloud',
							bullets: ['lançamento go-to-market de produto']
						}
					]
				})
			)[0]?.status
		).toBe('covered');
	});

	it('e) letter Kubernetes without history is dropped; a sibling with Kubernetes is kept', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText: 'Backend Engineer\nHarbor Systems\n\nRequirements:\n- Kubernetes\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Backend Engineer',
			keywords: []
		};
		const input = {
			profile: baseProfile(),
			job,
			approvedFacts: [],
			lang: 'en' as const,
			templateId: 'harvard-mcs',
			companyBriefing: briefing
		};
		const draft = buildLetterDeterministic(input);
		const leak =
			'I led Kubernetes clusters for this Backend Engineer role at Harbor Systems with the team.';
		const leaked = await tailorLetter(
			input,
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, leak, draft.paragraphs[2]!]
			})
		);
		expect(leaked.paragraphs.join('\n')).not.toMatch(/kubernetes/i);
		expect(leaked.html).not.toMatch(/kubernetes/i);

		const siblingInput = {
			...input,
			profile: baseProfile({ skills: ['TypeScript', 'PostgreSQL', 'Kubernetes'] })
		};
		const siblingDraft = buildLetterDeterministic(siblingInput);
		const sibling = await tailorLetter(
			siblingInput,
			providerReturning({
				paragraphs: [
					siblingDraft.paragraphs[0]!,
					'At Acme Cloud I used Kubernetes with TypeScript on the Backend Engineer team.',
					siblingDraft.paragraphs[2]!
				]
			})
		);
		expect(sibling.via).toBe('llm');
		expect(sibling.paragraphs.join('\n')).toMatch(/kubernetes/i);
	});

	it('f) EN job with PT requested flags English output and accepts Portuguese output', async () => {
		const job: JobTarget = {
			source: 'paste',
			rawText: 'Backend Engineer\nHarbor Systems\n\nRequirements:\n- TypeScript',
			companyName: 'Harbor Systems',
			jobTitle: 'Backend Engineer',
			keywords: []
		};
		const englishBody = {
			headerLines: ['Jordan Example', 'Platform Engineer'],
			sections: [
				{
					id: 'experience',
					title: 'Experience',
					content: 'The candidate has experience with the skills listed below and shipped the work.'
				},
				{ id: 'skills', title: 'Skills', content: 'TypeScript\nPostgreSQL' }
			]
		};
		const mismatch = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'pt',
				companyBriefing: { ...briefing, lang: 'pt' },
				approvedFacts: []
			},
			providerReturning(englishBody)
		);
		expect(mismatch.status.warnings.some((w) => w.kind === 'lang_mismatch')).toBe(true);

		const portugueseBody = {
			headerLines: ['Jordan Example', 'Platform Engineer'],
			sections: [
				{
					id: 'experience',
					title: 'Experiência',
					content: 'A pessoa candidata tem experiência com as competências abaixo para a equipa.'
				},
				{
					id: 'education',
					title: 'Formação',
					content: 'Licenciatura em Informática · State University'
				},
				{ id: 'skills', title: 'Competências', content: 'TypeScript\nPostgreSQL' }
			]
		};
		const ok = await tailorCv(
			{
				profile: baseProfile(),
				template: getTemplate('harvard-college'),
				job,
				lang: 'pt',
				companyBriefing: { ...briefing, lang: 'pt' },
				approvedFacts: []
			},
			providerReturning(portugueseBody)
		);
		expect(ok.status.warnings.some((w) => w.kind === 'lang_mismatch')).toBe(false);
	});
});
