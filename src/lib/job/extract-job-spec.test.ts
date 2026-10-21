import { describe, expect, it } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { emptyJobTarget } from '$lib/domain/application';
import { detectPostingLang, extractJobSpec, groundedInPosting } from './extract-job-spec';
import { deriveApplicationJobSpec, jobSourceHash } from './application-job-spec';

const POSTING = `
Backend Engineer
Northwind Labs — Remote

About the role:
We are hiring a backend engineer to build APIs for operators who care about uptime.

Requirements:
- Java
- Spring Boot
- REST
- SQL
- Kafka
- Kubernetes
`.trim();

const job = emptyJobTarget({
	source: 'paste',
	rawText: POSTING,
	companyName: 'Northwind Labs',
	jobTitle: 'Backend Engineer',
	keywords: []
});

function providerReturning(payload: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>() {
			return payload as T;
		}
	};
}

function providerSequence(payloads: unknown[]): LlmProvider {
	let i = 0;
	return {
		id: 'noop',
		async completeJson<T>() {
			const next = payloads[Math.min(i, payloads.length - 1)];
			i += 1;
			if (next instanceof Error) throw next;
			return next as T;
		}
	};
}

function providerThrowing(error: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(): Promise<T> {
			throw error;
		}
	};
}

describe('detectPostingLang / groundedInPosting', () => {
	it('detects EN from function words in the posting', () => {
		expect(detectPostingLang(POSTING)).toBe('en');
		expect(detectPostingLang('Requisitos da vaga com experiência para a empresa')).toBe('pt');
	});

	it('keeps phrases that appear in the posting and drops invented ones', () => {
		expect(groundedInPosting('Spring Boot', POSTING)).toBe('Spring Boot');
		expect(groundedInPosting('Colony on Mars', POSTING)).toBeUndefined();
	});
});

describe('extractJobSpec', () => {
	it('returns a deterministic spec when there is no provider', async () => {
		const result = await extractJobSpec({ job }, null);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('no_provider');
		expect(result.status).toMatchObject({ source: 'fallback', code: null });
		expect(result.stages).toEqual([{ step: 'extract_job_spec', state: 'fallback' }]);
		expect(result.jobSpec.edited).toBe(false);
		expect(result.jobSpec.sourceHash).toBe(jobSourceHash(POSTING));
		expect(result.jobSpec.mustHave.some((item) => /java|spring/i.test(item))).toBe(true);
		expect(result.role).toBe('Backend Engineer');
		expect(result.company).toBe('Northwind Labs');
		expect(result.language).toBe('en');
	});

	it('keeps an edited stored spec without calling the provider', async () => {
		const stored = {
			...deriveApplicationJobSpec(job),
			keywords: ['uptime-slo'],
			edited: true
		};
		const calls: CompleteJsonInput[] = [];
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(req: CompleteJsonInput) {
				calls.push(req);
				return {} as T;
			}
		};
		const result = await extractJobSpec({ job, stored }, provider);
		expect(calls).toHaveLength(0);
		expect(result.jobSpec.keywords).toContain('uptime-slo');
		expect(result.via).toBe('deterministic');
		expect(result.status.source).toBe('fallback');
	});

	it('accepts grounded LLM fields and drops invented requirements', async () => {
		const result = await extractJobSpec(
			{ job },
			providerReturning({
				keywords: ['Java', 'ColonyOnMars'],
				mustHave: ['Spring Boot', 'Led a moon base'],
				excerpt: 'We are hiring a backend engineer to build APIs',
				role: 'Backend Engineer',
				company: 'Northwind Labs',
				language: 'en'
			})
		);
		expect(result.via).toBe('llm');
		expect(result.status.source).toBe('llm');
		expect(result.jobSpec.keywords).toContain('Java');
		expect(result.jobSpec.keywords.join(' ')).not.toMatch(/ColonyOnMars/i);
		expect(result.jobSpec.mustHave).toContain('Spring Boot');
		expect(result.jobSpec.mustHave.join(' ')).not.toMatch(/moon base/i);
		expect(result.jobSpec.edited).toBe(false);
		expect(result.trace?.step).toBe('extract_job_spec');
		expect(result.trace?.promptHash).toMatch(/^[0-9a-f]+$/);
	});

	it('repairs once then returns schema_repaired', async () => {
		const result = await extractJobSpec(
			{ job },
			providerSequence([
				{ keywords: 'not-an-array' },
				{
					keywords: ['Java'],
					mustHave: ['Kubernetes'],
					excerpt: 'Requirements:\n- Java'
				}
			])
		);
		expect(result.via).toBe('llm');
		expect(result.status.warnings.some((w) => w.kind === 'schema_repaired')).toBe(true);
		expect(result.jobSpec.keywords).toContain('Java');
	});

	it('falls back on schema_invalid after a failed repair', async () => {
		const result = await extractJobSpec(
			{ job },
			providerSequence([{ keywords: 'bad' }, { still: 'bad' }])
		);
		expect(result.via).toBe('deterministic');
		expect(result.fallbackReason).toBe('error');
		expect(result.errorCode).toBe('schema_invalid');
		expect(result.status).toMatchObject({ source: 'fallback', code: 'schema_invalid' });
		expect(result.stages).toEqual([
			{ step: 'extract_job_spec', state: 'error', errorCode: 'schema_invalid' }
		]);
		expect(result.jobSpec).toEqual(deriveApplicationJobSpec(job));
	});

	it('maps AbortError to aborted and still returns a deterministic spec', async () => {
		const result = await extractJobSpec(
			{ job },
			providerThrowing(Object.assign(new Error('stopped'), { name: 'AbortError' }))
		);
		expect(result.errorCode).toBe('aborted');
		expect(result.status.code).toBe('aborted');
		expect(result.via).toBe('deterministic');
		expect(result.jobSpec.mustHave.length).toBeGreaterThan(0);
	});

	it('re-derives when asked even if the stored spec was edited', async () => {
		const stored = {
			...deriveApplicationJobSpec(job),
			keywords: ['hand-edited'],
			edited: true
		};
		const result = await extractJobSpec({ job, stored, rederive: true }, null);
		expect(result.jobSpec.edited).toBe(false);
		expect(result.jobSpec.keywords).not.toContain('hand-edited');
		expect(result.fallbackReason).toBe('no_provider');
	});
});
