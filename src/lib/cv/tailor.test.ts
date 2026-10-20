import { describe, expect, it } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { getTemplate } from '$lib/domain/template';
import { emptyProfile } from '$lib/domain/profile';
import type { GenerationErrorCode } from '$lib/ai/generation-trace';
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

describe('tailorCv grounding', () => {
	it('keeps JD wording in experience when employers and facts stay on the profile', async () => {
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
		expect(result.html).toContain('Spring Boot');
		expect(result.html).toContain('Acme Cloud');
		expect(result.html).toContain('Contoso Health');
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

	it('maps each provider error class to fallbackReason error and the matching errorCode', async () => {
		const cases: { error: unknown; errorCode: GenerationErrorCode }[] = [
			{ error: Object.assign(new Error('x'), { code: 'timeout' }), errorCode: 'timeout' },
			{ error: Object.assign(new Error('x'), { code: 'unauthorized' }), errorCode: 'unauthorized' },
			{
				error: Object.assign(new Error('x'), { code: 'model_not_found' }),
				errorCode: 'model_not_found'
			},
			{ error: Object.assign(new Error('x'), { code: 'unreachable' }), errorCode: 'unreachable' },
			{ error: Object.assign(new Error('x'), { code: 'invalid_json' }), errorCode: 'invalid_json' },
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
		}
	});
});
