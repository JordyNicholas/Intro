import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { createGeminiProvider } from '$lib/ai/gemini';
import { createOllamaProvider } from '$lib/ai/ollama';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import {
	buildLetterDeterministic,
	isBulletWallParagraph,
	isSkillsInventoryParagraph,
	letterNamesJobTitle
} from './build';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import { tailorLetter, type TailorLetterInput } from './tailor';

const job: JobTarget = {
	source: 'paste',
	rawText: `
Backend Engineer
Northwind Labs — Remote

Requirements:
- Java
- Spring Boot
- REST
- SQL
- Kafka
- Kubernetes

Nice to have:
- Open Finance
`.trim(),
	companyName: 'Northwind Labs',
	jobTitle: 'Backend Engineer',
	location: 'Remote',
	keywords: ['java', 'kafka']
};

const profile = emptyProfile({
	identity: {
		fullName: 'Jordan Example',
		headline: 'Platform Engineer',
		email: 'jordan@example.com'
	},
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2022',
			end: 'Present',
			bullets: ['Implemented partner integrations']
		},
		{
			id: 'e2',
			title: 'Software Engineer',
			company: 'Contoso Health',
			start: '2020',
			end: '2022',
			bullets: ['Built REST APIs for internal operators']
		}
	],
	education: [{ id: 'ed1', school: 'State University', degree: 'B.Sc. CS', details: [] }],
	skills: ['TypeScript', 'PostgreSQL']
});

const briefing: CompanyBriefing = {
	summary: 'Northwind Labs builds APIs for operators who care about uptime.',
	themes: ['APIs', 'uptime'],
	via: 'deterministic',
	updatedAt: new Date().toISOString(),
	lang: 'en'
};

function letterInput(overrides: Partial<TailorLetterInput> = {}): TailorLetterInput {
	return {
		profile,
		job,
		approvedFacts: [],
		lang: 'en',
		templateId: 'harvard-mcs',
		companyBriefing: briefing,
		...overrides
	};
}

function draftLetter(overrides: Partial<TailorLetterInput> = {}) {
	const input = letterInput(overrides);
	return buildLetterDeterministic(input);
}

function providerReturning(payload: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(_req: CompleteJsonInput) {
			return payload as T;
		}
	};
}

function providerThrowing(error: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(_req: CompleteJsonInput): Promise<T> {
			throw error;
		}
	};
}

const inventedEmployer =
	'At Globex Industries I invented cold fusion reactors across seventeen galaxies in classified 2014 work.';

describe('tailorLetter', () => {
	it.each([
		{
			lang: 'en' as const,
			title: 'Backend Engineer',
			opening: 'I am applying for the Backend Engineer role at Northwind Labs.',
			proof: 'I reduced deployment wait time by 12%.',
			invented: 'I reduced billing latency by 43%.',
			why: 'Northwind Labs reduced billing latency by 43%.'
		},
		{
			lang: 'pt' as const,
			title: 'Engenheira de Backend',
			opening: 'Quero me candidatar à vaga de Engenheira de Backend na Northwind Labs.',
			proof: 'Reduzi o tempo de implantação em 12%.',
			invented: 'Reduzi a latência de cobrança em 43%.',
			why: 'Northwind Labs reduziu a latência de cobrança em 43%.'
		}
	])(
		'keeps approved employer results separate from candidate results in $lang',
		async (fixture) => {
			const { lang, title, opening, proof, invented, why } = fixture;
			const input = letterInput({
				lang,
				job: { ...job, jobTitle: title },
				profile: {
					...profile,
					experience: [{ ...profile.experience[0], bullets: [proof] }]
				},
				approvedFacts: [
					{ id: 'company-result', sourceType: 'company_site', status: 'approved', claim: why }
				],
				companyBriefing: { ...briefing, lang, summary: why }
			});
			const result = await tailorLetter(
				input,
				providerReturning({
					paragraphs: [opening, `${proof} ${invented}`, why]
				})
			);
			expect(result.via).toBe('llm');
			expect(result.paragraphs.join(' ')).toContain(proof);
			expect(result.paragraphs).toContain(why);
			expect(result.paragraphs.join(' ')).not.toContain(invented);
			expect(result.status.warnings.some(({ kind }) => kind === 'unsupported_claim')).toBe(true);
		}
	);

	it('does not treat a cached company summary as a source for a new employer claim', async () => {
		const unsupported = 'Northwind Labs reduced billing latency by 43%.';
		const input = letterInput({
			approvedFacts: [],
			companyBriefing: { ...briefing, summary: unsupported }
		});
		const result = await tailorLetter(
			input,
			providerReturning({
				paragraphs: [
					'I am applying for the Backend Engineer role at Northwind Labs.',
					'I implemented partner integrations at Acme Cloud.',
					unsupported
				]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs.join(' ')).not.toContain('43%');
	});

	it('falls back to deterministic when the provider is null', async () => {
		const result = await tailorLetter(letterInput(), null);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('no_provider');
	});

	it('blocks a vacancy without jobTitle as incomplete', async () => {
		const result = await tailorLetter(
			letterInput({
				job: { ...job, jobTitle: undefined }
			}),
			providerReturning({ paragraphs: ['x'] })
		);
		expect(result.blockedReason).toBe('missing_job_title');
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('incomplete');
	});

	it('keeps via llm when the model returns the grounded deterministic paragraphs', async () => {
		const draft = draftLetter();
		expect(draft.paragraphs.length).toBeGreaterThanOrEqual(3);
		const result = await tailorLetter(
			letterInput(),
			providerReturning({ paragraphs: draft.paragraphs })
		);
		expect(result.via).toBe('llm');
		expect(result.fallbackReason).toBeUndefined();
		expect(result.paragraphs).toEqual(draft.paragraphs);
	});

	it('does not keep a JobSpec-only skill sentence with no candidate-history snippet', async () => {
		const draft = draftLetter();
		const leakSentence =
			'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, leakSentence, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs).not.toContain(leakSentence);
		expect(result.paragraphs.join('\n')).not.toMatch(/certified Kubernetes administrator/i);
		expect(result.html).not.toMatch(/kubernetes/i);
		expect(
			result.status.warnings.some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
		expect(result.status.coverage?.some((row) => /kubernetes/i.test(row.requirement))).toBe(true);
		expect(result.status.coverage?.find((row) => /kubernetes/i.test(row.requirement))?.status).toBe(
			'gap'
		);
	});

	it('strips only the job-only sentence from a mixed paragraph keepDraft would accept', async () => {
		const draft = draftLetter();
		const grounded = 'At Acme Cloud I implemented partner integrations for internal operators.';
		const leak = 'Também lidero squads de Kubernetes.';
		const mixed = `${grounded} ${leak}`;
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, mixed, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs.some((paragraph) => paragraph.includes(grounded))).toBe(true);
		expect(result.paragraphs.join('\n')).not.toMatch(/kubernetes/i);
		expect(result.html).not.toMatch(/kubernetes/i);
		expect(
			result.status.warnings.some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
	});

	it('does not remove Node from a grounded letter when Node.js is in the profile', async () => {
		const withNode = { ...profile, skills: [...profile.skills, 'Node.js'] };
		const draft = draftLetter({ profile: withNode });
		const sentence = 'At Acme Cloud I implemented partner integrations with Node for operators.';
		const result = await tailorLetter(
			letterInput({ profile: withNode }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs).toContain(sentence);
		expect(result.status.warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
	});

	it('removes a JobSpec-only C sentence when C is not in the profile', async () => {
		const spec = {
			keywords: [],
			mustHave: ['C', 'TypeScript'],
			excerpt: 'Requirements include C and TypeScript.'
		};
		const draft = draftLetter({ jobSpec: spec });
		const sentence = 'At Acme Cloud I implemented partner integrations in C for operators.';
		const usedC = 'I used C.';
		const result = await tailorLetter(
			letterInput({ jobSpec: spec }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, `${sentence} ${usedC}`, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs.join('\n')).not.toMatch(/\bC\b/);
		expect(result.html).not.toMatch(/\bC\b/);
		expect(result.status.warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
	});

	it('keeps C-level and R&D when C/R are JobSpec-only, and still drops I used C.', async () => {
		const spec = {
			keywords: [],
			mustHave: ['C', 'R'],
			excerpt: 'Requirements include C and R.'
		};
		const draft = draftLetter({ jobSpec: spec });
		const cLevel = 'At Acme Cloud I implemented partner integrations for C-level stakeholders.';
		const cSuite = 'At Acme Cloud I implemented partner integrations with C-suite operators.';
		const rnd = 'At Acme Cloud I implemented partner integrations for R&D operators.';
		const rndHtml = 'At Acme Cloud I implemented partner integrations for R&amp;D operators.';
		const gtm = 'At Acme Cloud I implemented partner integrations for go-to-market operators.';
		const usedC = 'I used C.';
		const mixed = `${cLevel} ${cSuite} ${rnd} ${rndHtml} ${gtm} ${usedC}`;
		const result = await tailorLetter(
			letterInput({ jobSpec: spec }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, mixed, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		const body = result.paragraphs.join('\n');
		expect(body).toContain(cLevel);
		expect(body).toContain(cSuite);
		expect(body).toContain(rnd);
		expect(body).toContain(rndHtml);
		expect(body).toContain(gtm);
		expect(body).not.toContain(usedC);
		expect(result.html).not.toContain(usedC);
		expect(result.status.warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
	});

	it('keeps C in the letter when C is in mustHave and in skills', async () => {
		const spec = {
			keywords: [],
			mustHave: ['C', 'TypeScript'],
			excerpt: 'Requirements include C and TypeScript.'
		};
		const withC = { ...profile, skills: [...profile.skills, 'C'] };
		const draft = draftLetter({ profile: withC, jobSpec: spec });
		const sentence = 'At Acme Cloud I implemented partner integrations in C for operators.';
		const result = await tailorLetter(
			letterInput({ profile: withC, jobSpec: spec }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs).toContain(sentence);
		expect(result.status.warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
	});

	it('does not remove C from a grounded letter when C is in skills', async () => {
		const withC = { ...profile, skills: [...profile.skills, 'C'] };
		const draft = draftLetter({ profile: withC });
		const sentence = 'At Acme Cloud I implemented partner integrations in C for operators.';
		const result = await tailorLetter(
			letterInput({ profile: withC }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.paragraphs).toContain(sentence);
		expect(result.status.warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
	});

	it('does not keep Kubernetes licensed only by a short skill or a vacancy title', async () => {
		const kubeJob: JobTarget = { ...job, jobTitle: 'Kubernetes Engineer' };
		const kubeProfile = { ...profile, skills: [...profile.skills, 'C', 'R'] };
		const draft = draftLetter({ profile: kubeProfile, job: kubeJob });
		const leakSentence =
			'I am a certified Kubernetes administrator applying for this Kubernetes Engineer role.';
		const result = await tailorLetter(
			letterInput({ profile: kubeProfile, job: kubeJob }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, leakSentence, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).not.toContain(leakSentence);
		expect(result.paragraphs.join('\n')).not.toMatch(/certified Kubernetes administrator/i);
	});

	it('does not keep a title and company taken from different history entries', async () => {
		const draft = draftLetter();
		const crossed = 'I was Software Engineer at Acme Cloud building internal operator tools.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, crossed, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).not.toContain(crossed);
		expect(result.via).toBe('llm');
	});

	it('does not keep an invented title at a real history company', async () => {
		const draft = draftLetter();
		const invented = 'As VP of Sales at Acme Cloud I led enterprise deals across the region.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, invented, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).not.toContain(invented);
		expect(result.via).toBe('llm');
	});

	it('does not treat Contoso as the history company Contoso Health', async () => {
		const draft = draftLetter();
		const prefix = 'I was Software Engineer at Contoso building internal operator tools.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, prefix, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).not.toContain(prefix);
		expect(result.via).toBe('llm');
	});

	it('does not treat Software Engineer as Senior Software Engineer', async () => {
		const seniorProfile = emptyProfile({
			...profile,
			experience: [
				{
					id: 'e1',
					title: 'Senior Software Engineer',
					company: 'Acme Cloud',
					start: '2022',
					end: 'Present',
					bullets: ['Implemented partner integrations']
				}
			]
		});
		const draft = draftLetter({ profile: seniorProfile });
		const contained = 'I was Software Engineer at Acme Cloud building internal operator tools.';
		const exact = 'I was Senior Software Engineer at Acme Cloud building internal operator tools.';
		const dropped = await tailorLetter(
			letterInput({ profile: seniorProfile }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, contained, draft.paragraphs[2]!]
			})
		);
		const kept = await tailorLetter(
			letterInput({ profile: seniorProfile }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, exact, draft.paragraphs[2]!]
			})
		);
		expect(dropped.paragraphs).not.toContain(contained);
		expect(kept.paragraphs).toContain(exact);
		expect(dropped.via).toBe('llm');
		expect(kept.via).toBe('llm');
	});

	it('grounds C# from the profile and drops C# that only appears in the JobSpec', async () => {
		const spec = { keywords: ['C#'], mustHave: ['C#'], excerpt: 'Requirements include C#.' };
		const withSkill = { ...profile, skills: [...profile.skills, 'C#'] };
		const sentence = 'I used C# in production services for internal operators at Acme Cloud.';
		const keptDraft = draftLetter({ profile: withSkill, jobSpec: spec });
		const kept = await tailorLetter(
			letterInput({ profile: withSkill, jobSpec: spec }),
			providerReturning({
				paragraphs: [keptDraft.paragraphs[0]!, sentence, keptDraft.paragraphs[2]!]
			})
		);
		const droppedDraft = draftLetter({ jobSpec: spec });
		const dropped = await tailorLetter(
			letterInput({ jobSpec: spec }),
			providerReturning({
				paragraphs: [droppedDraft.paragraphs[0]!, sentence, droppedDraft.paragraphs[2]!]
			})
		);
		expect(kept.paragraphs).toContain(sentence);
		expect(dropped.paragraphs).not.toContain(sentence);
	});

	it('treats profile Node as covering Node.js in the letter', async () => {
		const spec = {
			keywords: ['Node.js'],
			mustHave: ['Node.js'],
			excerpt: 'Requirements include Node.js.'
		};
		const withNode = { ...profile, skills: [...profile.skills, 'Node'] };
		const sentence = 'I shipped Node.js services for internal operators at Acme Cloud.';
		const draft = draftLetter({ profile: withNode, jobSpec: spec });
		const kept = await tailorLetter(
			letterInput({ profile: withNode, jobSpec: spec }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
			})
		);
		const dropped = await tailorLetter(
			letterInput({ jobSpec: spec }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
			})
		);
		expect(kept.paragraphs).toContain(sentence);
		expect(dropped.paragraphs).not.toContain(sentence);
	});

	it('does not keep a Portuguese na cross-entry title and company', async () => {
		const draft = draftLetter();
		const crossed = 'Fui Software Engineer na Acme Cloud construindo ferramentas internas.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, crossed, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).not.toContain(crossed);
		expect(result.via).toBe('llm');
	});

	it('keeps As/Como role phrases and Head of Platform when they share a history entry', async () => {
		const fabrikamProfile = {
			...profile,
			experience: [
				...profile.experience,
				{
					id: 'e3',
					title: 'Founder',
					company: 'Fabrikam',
					start: '2016',
					end: '2018',
					bullets: ['I built the first product.']
				},
				{
					id: 'e4',
					title: 'Head of Platform',
					company: 'Fabrikam',
					start: '2018',
					end: '2020',
					bullets: ['Shipped operator APIs.']
				},
				{
					id: 'e5',
					title: 'Gerente de Projetos',
					company: 'Fabrikam',
					start: '2014',
					end: '2016',
					bullets: ['Coordinated delivery.']
				}
			]
		};
		const draft = draftLetter({ profile: fabrikamProfile });
		const kept = [
			'As Founder at Fabrikam, I built the first product.',
			'As Head of Platform at Fabrikam I shipped operator APIs.',
			'Como Gerente de Projetos at Fabrikam I coordinated delivery.'
		];
		const result = await tailorLetter(
			letterInput({ profile: fabrikamProfile }),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, kept[1]!, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs).toContain(kept[1]);
		expect(result.via).toBe('llm');
		for (const sentence of kept) {
			const one = await tailorLetter(
				letterInput({ profile: fabrikamProfile }),
				providerReturning({
					paragraphs: [draft.paragraphs[0]!, sentence, draft.paragraphs[2]!]
				})
			);
			expect(one.paragraphs).toContain(sentence);
		}
	});

	it('does not leak an invented employer from a mixed LLM rewrite', async () => {
		const draft = draftLetter();
		const mixed = [draft.paragraphs[0]!, inventedEmployer, draft.paragraphs[2]!];
		const result = await tailorLetter(letterInput(), providerReturning({ paragraphs: mixed }));
		expect(result.html).not.toContain('Globex');
		expect(result.plainText).not.toContain('Globex');
		expect(result.plainText).not.toContain('Globex Industries');
	});

	it('keeps a separately grounded proof sentence beside an invented metric', async () => {
		const draft = draftLetter();
		const proof = 'I implemented partner integrations.';
		const invented = 'I reduced operating costs by 67%.';
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [draft.paragraphs[0]!, `${proof} ${invented}`, draft.paragraphs[2]!]
			})
		);
		expect(result.paragraphs[1]).toBe(proof);
		expect(result.plainText).not.toContain('67%');
		expect(result.status.warnings).toContainEqual({
			kind: 'unsupported_claim',
			sectionId: 'p1',
			message: `Claim is not in the candidate history: ${invented}`
		});
	});

	it('falls back as ungrounded when every LLM paragraph is invented', async () => {
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [
					'I am writing to apply for the Backend Engineer role at Globex Industries with lasting interest in their orbital program.',
					inventedEmployer,
					'I would welcome the chance to discuss Globex Industries and their unprecedented classified yields in more detail.'
				]
			})
		);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('ungrounded');
		expect(result.html).not.toContain('Globex');
		expect(result.plainText).not.toContain('Globex');
	});

	it('falls back as incomplete when the LLM returns fewer paragraphs than the template minimum', async () => {
		const draft = draftLetter();
		const result = await tailorLetter(
			letterInput(),
			providerReturning({ paragraphs: draft.paragraphs.slice(0, 2) })
		);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('incomplete');
	});

	it('falls back as incomplete when paragraphs never name the job title', async () => {
		const draft = draftLetter();
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [
					'Most recently I have worked as Platform Engineer at Acme Cloud building APIs for internal operators.',
					draft.paragraphs[1]!,
					draft.paragraphs[2]!
				]
			})
		);
		expect(
			letterNamesJobTitle(
				[
					'Most recently I have worked as Platform Engineer at Acme Cloud building APIs for internal operators.'
				],
				'Backend Engineer'
			)
		).toBe(false);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('incomplete');
	});

	it('discards skills-inventory and bullet-wall paragraphs before grounding', async () => {
		const draft = draftLetter();
		const skillsInventory =
			'Skills I can put to work in this Backend Engineer role include TypeScript, PostgreSQL, and Kafka.';
		const bulletWall =
			'Desenvolveu APIs internas para operadores. Criou fluxos de recuperação. Implementou integrações com parceiros.';
		expect(isSkillsInventoryParagraph(skillsInventory)).toBe(true);
		expect(isBulletWallParagraph(bulletWall)).toBe(true);
		const result = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [
					draft.paragraphs[0]!,
					skillsInventory,
					bulletWall,
					draft.paragraphs[1]!,
					draft.paragraphs[2]!
				]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.html).not.toMatch(/skills i can put to work/i);
		expect(result.plainText).not.toMatch(/skills i can put to work/i);
		expect(result.plainText).not.toMatch(/\bDesenvolveu\b/);
		expect(result.plainText).not.toMatch(/\bCriou\b/);
		expect(result.paragraphs).toEqual(draft.paragraphs);
	});

	it('maps timeout, unauthorized, and 429 errors to fallbackReason error', async () => {
		const cases = [
			Object.assign(new Error('x'), { code: 'timeout' }),
			Object.assign(new Error('x'), { code: 'unauthorized' }),
			new Error('429')
		];
		for (const error of cases) {
			const result = await tailorLetter(letterInput(), providerThrowing(error));
			expect(result.via).toBe('deterministic');
			expect(result.fallbackReason).toBe('error');
		}
	});

	it('G5: errorCode distinto por classe de erro (timeout/unauthorized/rate limit)', async () => {
		const timeout = await tailorLetter(
			letterInput(),
			providerThrowing(Object.assign(new Error('x'), { code: 'timeout' }))
		);
		const unauthorized = await tailorLetter(
			letterInput(),
			providerThrowing(Object.assign(new Error('x'), { code: 'unauthorized' }))
		);
		const rateLimit = await tailorLetter(letterInput(), providerThrowing(new Error('429')));
		expect(timeout).toMatchObject({ fallbackReason: 'error', errorCode: 'timeout' });
		expect(unauthorized).toMatchObject({
			fallbackReason: 'error',
			errorCode: 'unauthorized'
		});
		expect(rateLimit).toMatchObject({ fallbackReason: 'error', errorCode: 'rate_limited' });
	});

	it('maps each provider error class to fallbackReason error and the matching errorCode', async () => {
		const cases: { error: unknown; errorCode: GenerationErrorCode }[] = [
			{ error: Object.assign(new Error('x'), { code: 'timeout' }), errorCode: 'timeout' },
			{ error: Object.assign(new Error('x'), { code: 'unauthorized' }), errorCode: 'unauthorized' },
			{
				error: Object.assign(new Error('x'), { code: 'model_not_found' }),
				errorCode: 'model_not_found'
			},
			{ error: Object.assign(new Error('x'), { code: 'unreachable' }), errorCode: 'unreachable' },
			{
				error: Object.assign(new Error('x'), { code: 'schema_invalid' }),
				errorCode: 'schema_invalid'
			},
			{
				error: Object.assign(new Error('x'), { code: 'invalid_json' }),
				errorCode: 'schema_invalid'
			},
			{ error: Object.assign(new Error('aborted'), { name: 'AbortError' }), errorCode: 'aborted' },
			{ error: Object.assign(new Error('429'), { status: 429 }), errorCode: 'rate_limited' },
			{ error: new Error('x'), errorCode: 'unknown' }
		];
		for (const { error, errorCode } of cases) {
			const result = await tailorLetter(letterInput(), providerThrowing(error));
			expect(result.via).toBe('deterministic');
			expect(result.fallbackReason).toBe('error');
			expect(result.errorCode).toBe(errorCode);
		}
	});

	it('merges swapped LLM paragraphs by index, so a reverted slot follows the array position', async () => {
		const platformJob: JobTarget = { ...job, jobTitle: 'Platform Engineer' };
		const draft = draftLetter({ job: platformJob });
		expect(draft.paragraphs.length).toBe(3);
		const swapped = [draft.paragraphs[1]!, inventedEmployer, draft.paragraphs[0]!];
		const result = await tailorLetter(
			letterInput({ job: platformJob }),
			providerReturning({ paragraphs: swapped })
		);
		expect(result.via).toBe('llm');
		expect(result.html).not.toContain('Globex');
		expect(result.plainText).not.toContain('Globex');
		// Merge por índice: proof no slot 0; Globex reverte para o proof; opening no slot 2 permanece.
		expect(result.paragraphs[0]).toBe(draft.paragraphs[1]);
		expect(result.paragraphs[1]).toBe(draft.paragraphs[1]);
		expect(result.paragraphs[2]).toBe(draft.paragraphs[0]);
		expect(result.paragraphs[2]).toMatch(/I am writing to apply/i);
	});

	it.fails('G6: merge por índice troca o papel do parágrafo revertido', async () => {
		// Merge por índice: opening no slot 2 é tratado como ungrounded e reverte para
		// draft[2] (fecho), trocando o papel do parágrafo revertido. O desejado é
		// preservar opening/proof/close mesmo com ordem ou quantidade diferentes.
		const platformJob: JobTarget = { ...job, jobTitle: 'Platform Engineer' };
		const draft = draftLetter({ job: platformJob });
		const swapped = [draft.paragraphs[1]!, inventedEmployer, draft.paragraphs[0]!];
		const result = await tailorLetter(
			letterInput({ job: platformJob }),
			providerReturning({ paragraphs: swapped })
		);
		expect(result.via).toBe('llm');
		expect(result.html).not.toContain('Globex');
		expect(result.paragraphs[0]).toMatch(/I am writing to apply/i);
		expect(result.paragraphs[1]).toBe(draft.paragraphs[1]);
		expect(result.paragraphs[2]).toBe(draft.paragraphs[2]);
		expect(letterNamesJobTitle(result.paragraphs, 'Platform Engineer')).toBe(true);
	});

	it.each([
		{
			lang: 'en' as const,
			role: 'Backend Engineer (Platform)',
			badge: ' — Remote',
			templateId: 'harvard-mcs'
		},
		{
			lang: 'pt' as const,
			role: 'Engenheiro de Backend Sênior',
			badge: ' (Híbrido)',
			templateId: 'harvard-mcs'
		}
	])(
		'keeps an assisted letter that names the exact role without a posting badge ($lang)',
		async ({ lang, role, badge, templateId }) => {
			const target = { ...job, jobTitle: role };
			const draft = draftLetter({ job: target, lang, templateId });
			const result = await tailorLetter(
				letterInput({ job: { ...target, jobTitle: role + badge }, lang, templateId }),
				providerReturning({ paragraphs: draft.paragraphs })
			);
			expect(letterNamesJobTitle(draft.paragraphs, role + badge), draft.paragraphs[0]).toBe(true);

			expect(result.via).toBe('llm');
			expect(result.fallbackReason).toBeUndefined();
			expect(result.plainText).toContain(role);
			expect(result.plainText).not.toContain(badge.trim());
		}
	);

	it.each([
		[
			'Backend Engineer — Remote',
			'I am writing to apply for the Senior Backend Engineer role at Northwind Labs.'
		],
		[
			'Backend Engineer — Remote',
			'I am writing to apply for the Backend Engineer II role at Northwind Labs.'
		],
		[
			'Backend Engineer (Platform) — Remote',
			'I am writing to apply for the Backend Engineer role at Northwind Labs.'
		],
		[
			'Backend Engineer — Senior',
			'I am writing to apply for the Backend Engineer role at Northwind Labs.'
		],
		[
			'Backend Engineer — Hybrid',
			'I am writing to apply for a different role; I worked with a Backend Engineer.'
		],
		[
			'Engenheiro de Backend Sênior (Remoto)',
			'Candidato-me à vaga de Engenheiro de Backend em Northwind Labs.'
		]
	])(
		'falls back when the opening changes or merely mentions the role: %s / %s',
		async (jobTitle, opening) => {
			const draft = draftLetter();
			const result = await tailorLetter(
				letterInput({ job: { ...job, jobTitle } }),
				providerReturning({ paragraphs: [opening, ...draft.paragraphs.slice(1)] })
			);
			expect(result.via).toBe('deterministic');
			expect(result.fallbackReason).toBe('incomplete');
		}
	);

	it('falls back as incomplete when the opening omits a role specialization', async () => {
		const noisyJob: JobTarget = {
			...job,
			jobTitle: 'Backend Engineer (Platform) — Remote'
		};
		const cleanDraft = draftLetter();
		const result = await tailorLetter(
			letterInput({ job: noisyJob }),
			providerReturning({ paragraphs: cleanDraft.paragraphs })
		);
		expect(letterNamesJobTitle(cleanDraft.paragraphs, noisyJob.jobTitle!)).toBe(false);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('incomplete');
	});

	it('falls back as incomplete when the opening translates the job title', async () => {
		const draft = draftLetter();
		const translated = [
			'Candidato-me à vaga de Engenheiro de Backend em Northwind Labs com interesse em APIs estáveis.',
			draft.paragraphs[1]!,
			draft.paragraphs[2]!
		];
		const result = await tailorLetter(letterInput(), providerReturning({ paragraphs: translated }));
		expect(letterNamesJobTitle(translated, 'Backend Engineer')).toBe(false);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('incomplete');
	});

	it.fails('G6: tradução do cargo ainda não conta como letterNamesJobTitle', async () => {
		const cleanDraft = draftLetter();

		const translated = await tailorLetter(
			letterInput(),
			providerReturning({
				paragraphs: [
					'Candidato-me à vaga de Engenheiro de Backend em Northwind Labs com interesse em APIs estáveis.',
					cleanDraft.paragraphs[1]!,
					cleanDraft.paragraphs[2]!
				]
			})
		);
		expect(translated.via).toBe('llm');
		expect(translated.fallbackReason).toBeUndefined();
		expect(translated.plainText).toMatch(/Engenheiro de Backend|Backend Engineer/);
	});
});

describe('tailorLetter with a real HTTP 429', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	function stubHttp429() {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: false,
				status: 429,
				text: async () => 'Too Many Requests'
			})
		);
	}

	it('OpenAI-compatible 429 ends as rate_limited with fallbackReason error', async () => {
		stubHttp429();
		const result = await tailorLetter(
			letterInput(),
			createOpenAiProvider({ apiKey: 'sk-test', model: 'gpt-4.1-mini' })
		);
		expect(result.fallbackReason).toBe('error');
		expect(result.errorCode).toBe('rate_limited');
	});

	it('Gemini 429 ends as rate_limited with fallbackReason error', async () => {
		stubHttp429();
		const result = await tailorLetter(
			letterInput(),
			createGeminiProvider({ apiKey: 'test-key', model: 'gemini-flash-latest' })
		);
		expect(result.fallbackReason).toBe('error');
		expect(result.errorCode).toBe('rate_limited');
	});

	it('Ollama 429 ends as rate_limited with fallbackReason error', async () => {
		stubHttp429();
		const result = await tailorLetter(letterInput(), createOllamaProvider({ model: 'llama3.2' }));
		expect(result.fallbackReason).toBe('error');
		expect(result.errorCode).toBe('rate_limited');
	});
});
