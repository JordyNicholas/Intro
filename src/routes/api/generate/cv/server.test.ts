import { jobSourceHash } from '$lib/job/application-job-spec';
import { withReviewedFit } from '$lib/testing/fit-review';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiConnection, CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { resolveProvider } from '$lib/ai/registry';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn()
}));

const TEST_API_KEY = 'TEST_KEY_NOT_REAL';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Backend Engineer\nNorthwind Labs — Remote\nRequirements:\n- Java\n',
	companyName: 'Northwind Labs',
	jobTitle: 'Backend Engineer',
	location: 'Remote',
	keywords: ['java']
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

function providerThrowing(
	error: unknown,
	sink?: { messages?: CompleteJsonInput['messages'] }
): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(req: CompleteJsonInput): Promise<T> {
			if (sink) sink.messages = req.messages;
			throw error;
		}
	};
}

function promptHashFromMessages(messages: CompleteJsonInput['messages'] | undefined): string {
	const system = messages?.find((m) => m.role === 'system')?.content ?? '';
	const user = messages?.find((m) => m.role === 'user')?.content ?? '';
	return hashPrompt(system, user);
}

function applicationWith() {
	const application = createApplication({
		job,
		outputs: ['cv'],
		templateId: 'harvard-college',
		lang: 'en',
		profileId: profile.id
	});
	application.companyBriefing = briefing;
	return withReviewedFit(application, profile);
}

function readyConnection(): AiConnection {
	return {
		kind: 'api',
		provider: 'openai',
		model: 'gpt-4.1-mini',
		apiKey: TEST_API_KEY,
		status: 'ready'
	};
}

async function postCv(body: unknown) {
	const request = new Request('http://localhost/api/generate/cv', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const response = await POST({ request } as never);
	return { status: response.status, json: await response.json() };
}

describe('POST /api/generate/cv', () => {
	beforeEach(() => {
		vi.mocked(resolveProvider).mockReset();
	});

	it('returns only the approval receipt on a successful Manual request', async () => {
		const application = applicationWith();
		const { status, json } = await postCv({ application, profile });
		expect(status).toBe(200);
		expect(json.draftApproval).toEqual({
			version: 1,
			applicationId: application.id,
			fingerprint: expect.stringMatching(/^draft-approval-v1:[a-f0-9]{64}$/)
		});
		expect(json).not.toHaveProperty('approvalSnapshot');
	});

	it('blocks both manual and assisted requests without a current human review', async () => {
		const application = { ...applicationWith(), fitReview: undefined };
		for (const connection of [null, readyConnection()]) {
			const { status, json } = await postCv({ application, profile, connection });
			expect(status).toBe(409);
			expect(json.code).toBe('fit_review_required');
		}
		expect(resolveProvider).not.toHaveBeenCalled();
	});

	it('returns errorCode timeout and a trace whose promptHash matches buildPrompt', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'timeout' }), sink)
		);
		const { status, json } = await postCv({
			application: applicationWith(),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			via: 'deterministic',
			fallbackReason: 'error',
			errorCode: 'timeout'
		});
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('returns errorCode unauthorized with a secret-free trace', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'unauthorized' }), sink)
		);
		const { status, json } = await postCv({
			application: applicationWith(),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json.errorCode).toBe('unauthorized');
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('returns fallbackReason no_provider when connection is omitted', async () => {
		const { status, json } = await postCv({
			application: applicationWith(),
			profile
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			via: 'deterministic',
			fallbackReason: 'no_provider'
		});
		expect(json.status.source).toBe('fallback');
	});

	it('returns 422 output_disabled for a fit-only application (empty outputs)', async () => {
		const application = createApplication({
			job,
			outputs: [],
			fit: true,
			templateId: 'harvard-college',
			lang: 'en',
			profileId: profile.id
		});
		application.companyBriefing = briefing;
		const { status, json } = await postCv({ application, profile });
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'output_disabled' });
	});

	it('marks a JobSpec mustHave absent from candidate history as unsupported', async () => {
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'noop',
			async completeJson<T>() {
				return {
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
						{ id: 'skills', title: 'Skills', content: 'TypeScript\nPostgreSQL\nKubernetes' }
					]
				} as T;
			}
		});
		const application = applicationWith();
		application.jobSpec = {
			keywords: ['kubernetes'],
			mustHave: ['Kubernetes'],
			excerpt: 'Requirements:\n- Kubernetes',
			edited: true,
			sourceHash: jobSourceHash(job.rawText)
		};
		const { status, json } = await postCv({
			application: withReviewedFit(application, profile),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json.via).toBe('llm');
		const kube = (json.sections as { claims: { text: string; supported: boolean }[] }[])
			.flatMap((section) => section.claims)
			.filter((claim) => /kubernetes/i.test(claim.text));
		expect(kube.length).toBeGreaterThan(0);
		expect(kube.every((claim) => claim.supported === false)).toBe(true);
		expect(
			(json.status.warnings as { kind: string; message: string }[]).some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
		expect(String(json.html)).not.toMatch(/Kubernetes/i);
		const coverage = json.status.coverage as { requirement: string; status: string }[];
		expect(coverage.find((row) => /kubernetes/i.test(row.requirement))?.status).toBe('gap');
	});

	it('returns errorCode invalid_json when the body is not JSON', async () => {
		const { status, json } = await postCv('not-json{');
		expect(status).toBe(400);
		expect(json).toMatchObject({
			ok: false,
			code: 'invalid_json',
			errorCode: 'invalid_json'
		});
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	describe('request abort', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
		});

		it('propagates request AbortSignal to provider fetch and returns aborted', async () => {
			const controller = new AbortController();
			const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
				controller.abort();
				expect(init?.signal).toBeDefined();
				expect(init?.signal?.aborted).toBe(true);
				return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
			});
			vi.stubGlobal('fetch', fetchMock);
			vi.mocked(resolveProvider).mockReturnValue(
				createOpenAiProvider({ apiKey: TEST_API_KEY, model: 'gpt-4.1-mini' })
			);

			const request = new Request('http://localhost/api/generate/cv', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: applicationWith(),
					profile,
					connection: readyConnection()
				}),
				signal: controller.signal
			});
			const response = await POST({ request } as never);
			const json = await response.json();

			expect(fetchMock).toHaveBeenCalled();
			const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
			expect(init?.signal?.aborted).toBe(true);
			expect(json).toMatchObject({
				ok: true,
				via: 'deterministic',
				fallbackReason: 'error',
				errorCode: 'aborted',
				status: { source: 'fallback', code: 'aborted' },
				stages: [{ step: 'tailor_cv', state: 'error', errorCode: 'aborted' }]
			});
			expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
		});
	});
});
