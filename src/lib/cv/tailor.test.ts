import { describe, expect, it, vi } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { getTemplate } from '$lib/domain/template';
import { emptyProfile } from '$lib/domain/profile';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import { tailorCv } from './tailor';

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
	keywords: ['com', 'ncia']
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

function providerSequence(payloads: unknown[]): LlmProvider {
	let i = 0;
	return {
		id: 'noop',
		async completeJson<T>(_req: CompleteJsonInput): Promise<T> {
			const next = payloads[Math.min(i, payloads.length - 1)];
			i += 1;
			if (next instanceof Error) throw next;
			return next as T;
		}
	};
}

const groundedPayload = {
	headerLines: ['Jordan Example', 'Platform Engineer'],
	sections: [
		{ id: 'education', title: 'Education', content: 'B.Sc. CS · State University' },
		{
			id: 'experience',
			title: 'Experience',
			content: [
				'Platform Engineer · Acme Cloud',
				'2022 – Present',
				'- Implemented partner integrations',
				'',
				'Software Engineer · Contoso Health',
				'2020 – 2022',
				'- Built REST APIs for internal operators'
			].join('\n'),
			claims: [
				{ text: 'Implemented partner integrations', supported: true, sourceRef: 'experience[0]' },
				{
					text: 'Built REST APIs for internal operators',
					supported: true,
					sourceRef: 'experience[1]'
				}
			]
		},
		{ id: 'skills', title: 'Skills', content: 'TypeScript\nPostgreSQL' }
	]
};

describe('tailorCv grounding', () => {
	it('does not copy JD wording as candidate facts', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
				headerLines: ['Jordan Example', 'Platform Engineer'],
				sections: [
					{
						id: 'education',
						body: 'B.Sc. CS · State University'
					},
					{
						id: 'experience',
						body: [
							'Platform Engineer · Acme Cloud',
							'2022 – Present',
							'- Implemented partner integrations in Spring Boot for Open Finance operators using Kafka, Kubernetes, and REST APIs across partner institutions.',
							'',
							'Software Engineer · Contoso Health',
							'2020 – 2022',
							'- Built REST APIs for internal operators on Java services.'
						].join('\n')
					},
					{ id: 'skills', body: 'TypeScript\nPostgreSQL' }
				]
			})
		);
		expect(result.via).toBe('llm');
		expect(result.html).toContain('Acme Cloud');
		expect(result.html).toContain('Contoso Health');
		const claims = result.sections.flatMap((section) => section.claims);
		for (const skill of ['Spring Boot', 'Kafka', 'Kubernetes']) {
			const hits = claims.filter((claim) => claim.text.toLowerCase().includes(skill.toLowerCase()));
			expect(hits.every((claim) => claim.supported === false)).toBe(true);
		}
		expect(result.status.warnings.some((w) => w.kind === 'unsupported_claim')).toBe(true);
		expect(result.stages).toEqual([{ step: 'tailor_cv', state: 'ok' }]);
		expect(result.html).not.toMatch(/Kubernetes|Spring Boot|\bKafka\b/i);
	});

	it('never marks a job-required skill absent from candidate history as supported', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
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
					{
						id: 'skills',
						title: 'Skills',
						content: 'TypeScript\nPostgreSQL\nKubernetes',
						claims: [
							{ text: 'TypeScript', supported: true, sourceRef: 'skills[0]' },
							{ text: 'PostgreSQL', supported: true, sourceRef: 'skills[1]' },
							{ text: 'Kubernetes', supported: true, sourceRef: 'skills[9]' }
						]
					}
				]
			})
		);
		const kube = result.sections
			.flatMap((section) => section.claims)
			.filter((claim) => /kubernetes/i.test(claim.text));
		expect(kube.length).toBeGreaterThan(0);
		expect(kube.every((claim) => claim.supported === false)).toBe(true);
		expect(
			result.status.warnings.some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
		expect(result.html).not.toMatch(/Kubernetes/i);
		const coverage = result.status.coverage ?? [];
		expect(coverage.length).toBeGreaterThan(0);
		expect(coverage.find((row) => /kubernetes/i.test(row.requirement))?.status).toBe('gap');
		expect(coverage.find((row) => /\bREST\b/i.test(row.requirement))?.status).toBe('covered');
		expect(coverage.find((row) => /\bREST\b/i.test(row.requirement))?.quote).toMatch(/REST/i);
	});

	it('emits unsupported_claim for invented year, metric, and org instead of silent revert', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
				headerLines: ['Jordan Example', 'Platform Engineer'],
				sections: [
					{ id: 'education', body: 'B.Sc. CS · State University' },
					{
						id: 'experience',
						body: [
							'Engineer · Globex Industries',
							'2014 – Present',
							'- Invented cold fusion reactors with 47% orbital yield.'
						].join('\n')
					},
					{ id: 'skills', body: 'TypeScript\nPostgreSQL' }
				]
			})
		);
		expect(result.html).toContain('Acme Cloud');
		expect(result.html).not.toContain('Globex');
		const experience = result.sections.find((section) => section.id === 'experience');
		const texts = [
			...(experience?.claims.map((claim) => claim.text) ?? []),
			...result.status.warnings.map((warning) => warning.message)
		].join('\n');
		expect(texts).toMatch(/2014/);
		expect(texts).toMatch(/47%/);
		expect(texts).toMatch(/Globex/);
		expect(
			experience?.claims.some((claim) => /2014/.test(claim.text) && claim.supported === false)
		).toBe(true);
		expect(
			experience?.claims.some((claim) => /47%/.test(claim.text) && claim.supported === false)
		).toBe(true);
		expect(
			experience?.claims.some((claim) => /Globex/.test(claim.text) && claim.supported === false)
		).toBe(true);
		expect(result.status.warnings.some((warning) => warning.kind === 'unsupported_claim')).toBe(
			true
		);
	});

	it('does not omit experience when the LLM rewrite invents an employer', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
				headerLines: ['Jordan Example', 'Platform Engineer'],
				sections: [
					{
						id: 'education',
						body: 'B.Sc. CS · State University'
					},
					{
						id: 'experience',
						body: [
							'Engineer · Globex Industries',
							'2014 – Present',
							'- Invented cold fusion reactors in Spring Boot with 47% orbital yield.'
						].join('\n')
					},
					{ id: 'skills', body: 'TypeScript and PostgreSQL' }
				]
			})
		);
		expect(result.html).toContain('Acme Cloud');
		expect(result.html).toContain('Contoso Health');
		expect(result.html).not.toContain('Globex');
		expect(result.html).toMatch(/Experience/i);
	});

	it('keeps both profile jobs when the LLM omits the experience section', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
				headerLines: ['Jordan Example'],
				sections: [{ id: 'skills', body: 'TypeScript\nPostgreSQL' }]
			})
		);
		expect(result.html).toContain('Acme Cloud');
		expect(result.html).toContain('Contoso Health');
		expect(result.via).toBe('llm');
	});

	it('keeps fallbackReason no_provider when the provider is null', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			null
		);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('no_provider');
		expect(result.status.source).toBe('fallback');
		expect(result.stages).toEqual([{ step: 'tailor_cv', state: 'fallback' }]);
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
			const result = await tailorCv(
				{
					profile,
					template: getTemplate('harvard-college'),
					job,
					lang: 'en',
					companyBriefing: briefing,
					approvedFacts: []
				},
				providerThrowing(error)
			);
			expect(result.via).toBe('deterministic');
			expect(result.fallbackReason).toBe('error');
			expect(result.errorCode).toBe(errorCode);
			expect(result.status.source).toBe('fallback');
			expect(result.stages[0]).toMatchObject({
				step: 'tailor_cv',
				state: 'error',
				errorCode
			});
		}
	});

	it('returns structured sections when the LLM payload is schema-valid', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning(groundedPayload)
		);
		expect(result.via).toBe('llm');
		expect(result.status.source).toBe('llm');
		expect(result.status.code).toBeNull();
		expect(
			result.sections.some((s) => s.id === 'experience' && s.content.includes('Acme Cloud'))
		).toBe(true);
		expect(result.stages).toEqual([{ step: 'tailor_cv', state: 'ok' }]);
	});

	it('repairs once after a schema failure and then succeeds', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerSequence([{ not: 'a cv' }, groundedPayload])
		);
		expect(result.via).toBe('llm');
		expect(result.status.source).toBe('llm');
		expect(result.status.warnings.some((w) => w.kind === 'schema_repaired')).toBe(true);
		expect(result.sections.flatMap((s) => s.claims).every((c) => c.span == null)).toBe(true);
	});

	it('falls back with schema_invalid when repair still fails the schema', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerSequence([{ not: 'a cv' }, { still: 'invalid' }])
		);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('error');
		expect(result.errorCode).toBe('schema_invalid');
		expect(result.status).toMatchObject({ source: 'fallback', code: 'schema_invalid' });
		expect(result.stages).toEqual([
			{ step: 'tailor_cv', state: 'error', errorCode: 'schema_invalid' }
		]);
	});

	it('maps unparseable LLM JSON to schema_invalid', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerThrowing(
				Object.assign(new Error('Model response was not valid JSON.'), {
					code: 'schema_invalid',
					rawText: 'not json at all'
				})
			)
		);
		expect(result.errorCode).toBe('schema_invalid');
		expect(result.status.source).toBe('fallback');
	});

	it('does not warn when the header is the Candidate placeholder plus email · LinkedIn', async () => {
		const unnamed = emptyProfile({
			identity: { email: 'jordan@example.com' },
			experience: profile.experience,
			education: profile.education,
			skills: profile.skills,
			links: ['https://linkedin.com/in/jordan']
		});
		const result = await tailorCv(
			{
				profile: unnamed,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: []
			},
			providerReturning({
				headerLines: ['Candidate', 'jordan@example.com · https://linkedin.com/in/jordan'],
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
			})
		);
		expect(result.status.warnings.filter((w) => w.kind === 'unsupported_claim')).toEqual([]);
		expect(result.html).toMatch(/Candidate/);
		expect(result.html).toMatch(/jordan@example\.com/);
	});

	it('audits a header that is only job/JobSpec words as unsupported', async () => {
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: [],
				jobSpec: {
					keywords: ['kubernetes'],
					mustHave: ['Kubernetes'],
					excerpt: 'Requirements:\n- Kubernetes',
					edited: true,
					sourceHash: 'abcd1234'
				}
			},
			providerReturning({
				headerLines: ['Kubernetes Specialist'],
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
			})
		);
		const header = result.sections.find((section) => section.id === 'header');
		const kubeClaims = (header?.claims ?? []).filter((claim) => /kubernetes/i.test(claim.text));
		expect(kubeClaims.length).toBeGreaterThan(0);
		expect(kubeClaims.every((claim) => claim.supported === false)).toBe(true);
		expect(
			result.status.warnings.some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
		expect(result.html).not.toMatch(/Kubernetes Specialist/i);
		expect(result.html).toContain('Jordan Example');
	});

	it('uses a stored edited JobSpec as prompt vocabulary, not candidate claims', async () => {
		let userJson = '';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(req: CompleteJsonInput) {
				userJson = req.messages.find((m) => m.role === 'user')?.content ?? '';
				return groundedPayload as T;
			}
		};
		const result = await tailorCv(
			{
				profile,
				template: getTemplate('harvard-college'),
				job,
				lang: 'en',
				companyBriefing: briefing,
				approvedFacts: [],
				jobSpec: {
					keywords: ['uptime-slo'],
					mustHave: ['Own production APIs'],
					excerpt: 'Northwind Labs is hiring a backend engineer.',
					edited: true,
					sourceHash: 'abcd1234'
				}
			},
			provider
		);
		const user = JSON.parse(userJson) as {
			jobSpec: { keywords: string[]; mustHave: string[] };
			allowlist: string[];
		};
		expect(user.jobSpec.keywords).toContain('uptime-slo');
		expect(user.jobSpec.mustHave).toContain('Own production APIs');
		expect(user.allowlist.join('\n')).not.toMatch(/uptime-slo/i);
		expect(result.via).toBe('llm');
	});

	it('maps HTTP 429 to rate_limited and does not treat it as schema_invalid', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: false,
				status: 429,
				text: async () => 'Too Many Requests'
			})
		);
		try {
			const result = await tailorCv(
				{
					profile,
					template: getTemplate('harvard-college'),
					job,
					lang: 'en',
					companyBriefing: briefing,
					approvedFacts: []
				},
				createOpenAiProvider({ apiKey: 'sk-test', model: 'gpt-4.1-mini' })
			);
			expect(result.fallbackReason).toBe('error');
			expect(result.errorCode).toBe('rate_limited');
			expect(result.status.code).toBe('rate_limited');
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
