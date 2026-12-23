import { withReviewedFit } from '$lib/testing/fit-review';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiConnection, CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { resolveProvider } from '$lib/ai/registry';
import { createGeminiProvider } from '$lib/ai/gemini';
import { createOllamaProvider } from '$lib/ai/ollama';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { buildLetterDeterministic } from '$lib/letter/build';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn()
}));

const TEST_API_KEY = 'TEST_KEY_NOT_REAL';
const manualConnection: AiConnection = { kind: 'manual', provider: 'manual', status: 'manual' };

const job: JobTarget = {
	source: 'paste',
	rawText: `
Backend Engineer
Northwind Labs — Remote

Requirements:
- Java
- Spring Boot
- REST
`.trim(),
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

function providerReturning(payload: unknown): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(_req: CompleteJsonInput) {
			return payload as T;
		}
	};
}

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

function applicationWith(overrides: {
	outputs?: ('cv' | 'letter')[];
	fit?: boolean;
	job?: JobTarget;
	lang?: 'en' | 'pt';
}) {
	const application = createApplication({
		job: overrides.job ?? job,
		outputs: overrides.outputs ?? ['letter'],
		fit: overrides.fit,
		letterTemplateId: 'harvard-mcs',
		lang: overrides.lang ?? 'en',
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

async function postLetter(body: unknown) {
	const request = new Request('http://localhost/api/generate/letter', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const response = await POST({ request } as never);
	return { status: response.status, json: await response.json() };
}

describe('POST /api/generate/letter', () => {
	beforeEach(() => {
		vi.mocked(resolveProvider).mockReset();
	});

	it('returns only the approval receipt on a successful Manual request', async () => {
		const application = applicationWith({});
		const { status, json } = await postLetter({
			application,
			profile,
			connection: manualConnection
		});
		expect(status).toBe(200);
		expect(json.draftApproval).toEqual({
			version: 1,
			applicationId: application.id,
			fingerprint: expect.stringMatching(/^draft-approval-v1:[a-f0-9]{64}$/)
		});
		expect(json).not.toHaveProperty('approvalSnapshot');
	});

	it('returns 400 invalid_json when the body is not JSON', async () => {
		const { status, json } = await postLetter('not-json{');
		expect(status).toBe(400);
		expect(json).toMatchObject({ ok: false, code: 'invalid_json' });
	});

	it('returns 400 missing_context without application', async () => {
		const { status, json } = await postLetter({ profile });
		expect(status).toBe(400);
		expect(json).toMatchObject({ ok: false, code: 'missing_context' });
	});

	it('returns 400 missing_context without profile', async () => {
		const { status, json } = await postLetter({ application: applicationWith({}) });
		expect(status).toBe(400);
		expect(json).toMatchObject({ ok: false, code: 'missing_context' });
	});

	it('returns 422 output_disabled when letter is not in outputs', async () => {
		const { status, json } = await postLetter({
			application: applicationWith({ outputs: ['cv'] }),
			profile
		});
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'output_disabled' });
	});

	it('returns 422 output_disabled for a fit-only application (empty outputs)', async () => {
		const { status, json } = await postLetter({
			application: applicationWith({ outputs: [], fit: true }),
			profile
		});
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'output_disabled' });
	});

	it('returns 422 missing_job_title when the vacancy has no jobTitle', async () => {
		const { status, json } = await postLetter({
			application: applicationWith({ job: { ...job, jobTitle: undefined } }),
			profile,
			connection: manualConnection
		});
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'missing_job_title' });
	});

	it.each([
		undefined,
		null,
		{ ...readyConnection(), status: 'needs_setup' },
		{ ...readyConnection(), provider: 'noop' },
		readyConnection()
	])(
		'rejects unavailable connection without a deterministic replacement (%j)',
		async (connection) => {
			const { status, json } = await postLetter({
				application: applicationWith({}),
				profile,
				connection
			});
			expect(status).toBe(409);
			expect(json).toMatchObject({ ok: false, code: 'ai_provider_required' });
			expect(json).not.toHaveProperty('html');
		}
	);

	it('reselects the current facts when a saved employer claim has been revoked', async () => {
		const firstClaim = 'Northwind Labs builds operators’ tools for regional partners.';
		const secondClaim = 'Northwind Labs maintains data platforms for regional partners.';
		const application = applicationWith({});
		application.companyFacts = [
			{ id: 'first', sourceType: 'company_site', status: 'approved', claim: firstClaim },
			{ id: 'second', sourceType: 'company_site', status: 'approved', claim: secondClaim }
		];
		const draft = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		const select = vi.fn();
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			async completeJson<T>(req: CompleteJsonInput): Promise<T> {
				if (req.messages[0]?.content.includes('STEP: Build a company briefing')) {
					select();
					return { factRefs: ['company_fact:1'] } as T;
				}
				return { paragraphs: draft.paragraphs } as T;
			}
		});

		const first = await postLetter({ application, profile, connection: readyConnection() });
		expect(first.json.companyBriefing).toMatchObject({ sourceFactIds: ['first'], via: 'llm' });
		application.companyBriefing = first.json.companyBriefing;
		application.companyFacts[0].status = 'rejected';
		const next = await postLetter({ application, profile, connection: readyConnection() });
		expect(select).toHaveBeenCalledTimes(2);
		expect(next.json.companyBriefing).toMatchObject({ sourceFactIds: ['second'], via: 'llm' });
		expect(next.json.companyBriefing.summary).toContain(secondClaim);
		expect(next.json.companyBriefing.summary).not.toContain(firstClaim);
	});

	it('returns via llm when connection is ready and the provider is grounded', async () => {
		const draft = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		vi.mocked(resolveProvider).mockReturnValue(providerReturning({ paragraphs: draft.paragraphs }));
		const { status, json } = await postLetter({
			application: applicationWith({}),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			via: 'llm',
			companyBriefing: { summary: 'Northwind Labs — role: Backend Engineer.', via: 'deterministic' }
		});
		expect(json.fallbackReason).toBeUndefined();
		expect(json.html).toEqual(expect.any(String));
		expect(String(json.html).length).toBeGreaterThan(0);
		expect(json.sections).toEqual(expect.any(Array));
		expect(json.status).toEqual(
			expect.objectContaining({
				source: 'llm',
				coverage: expect.any(Array)
			})
		);
		expect(json.stages).toEqual(expect.any(Array));
		expect(vi.mocked(resolveProvider)).toHaveBeenCalledOnce();
	});

	it('lets body.lang take precedence over application.lang', async () => {
		const { status, json } = await postLetter({
			application: applicationWith({ lang: 'pt' }),
			profile,
			lang: 'en',
			connection: manualConnection
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({ ok: true, lang: 'en' });
		expect(json.plainText).toMatch(/I am writing to apply/i);
		expect(json.plainText).not.toMatch(/Candidato-me/i);
	});

	it('does not serialize the test API key from connection', async () => {
		const draft = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		vi.mocked(resolveProvider).mockReturnValue(providerReturning({ paragraphs: draft.paragraphs }));
		const { status, json } = await postLetter({
			application: applicationWith({}),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({ ok: true, via: 'llm' });
		expect(json.html).toEqual(expect.any(String));
		expect(String(json.html).length).toBeGreaterThan(0);
		expect(vi.mocked(resolveProvider)).toHaveBeenCalledWith(
			expect.objectContaining({ apiKey: TEST_API_KEY })
		);
		expect(json).not.toHaveProperty('connection');
		expect(json).not.toHaveProperty('apiKey');
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('repairs malformed paragraphs once before the normal grounding pass', async () => {
		const valid = buildLetterDeterministic({ profile, job, approvedFacts: [], lang: 'en' });
		const calls: CompleteJsonInput[] = [];
		const provider: LlmProvider = {
			id: 'test',
			async completeJson<T>(request: CompleteJsonInput) {
				calls.push(request);
				return (calls.length === 1 ? { paragraphs: [42] } : { paragraphs: valid.paragraphs }) as T;
			}
		};
		vi.mocked(resolveProvider).mockReturnValue(provider);
		const { status, json } = await postLetter({
			application: applicationWith({}),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			via: 'llm',
			status: { warnings: [expect.objectContaining({ kind: 'schema_repaired' })] }
		});
		expect(calls).toHaveLength(2);
		expect(calls.every((request) => request.skipRepair)).toBe(true);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(calls[0]?.messages));
	});

	it.each([
		null,
		{ paragraphs: 'not a list' },
		{ paragraphs: [42] },
		{ paragraphs: ['x'.repeat(1201)] },
		{ paragraphs: Array(9).fill('too many') },
		{ paragraphs: [], extra: 'not allowed' }
	])('rejects an unusable reply without supplying a replacement letter (%j)', async (payload) => {
		let calls = 0;
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'test',
			async completeJson<T>() {
				calls++;
				return payload as T;
			}
		});
		const body = { application: applicationWith({}), profile };
		const { status, json } = await postLetter({ ...body, connection: readyConnection() });
		expect(status).toBe(422);
		expect(calls).toBe(2);
		expect(json).not.toHaveProperty('html');
		expect(json).not.toHaveProperty('plainText');
		expect(json).toMatchObject({
			ok: false,
			code: 'ai_draft_not_generated',
			fallbackReason: 'error',
			errorCode: 'schema_invalid'
		});
	});

	it('returns errorCode timeout and a trace whose promptHash matches buildPrompt', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'timeout' }), sink)
		);
		const { status, json } = await postLetter({
			application: applicationWith({}),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(422);
		expect(json).not.toHaveProperty('html');
		expect(json).toMatchObject({
			ok: false,
			code: 'ai_draft_not_generated',
			fallbackReason: 'error',
			errorCode: 'timeout'
		});
		expect(json).not.toHaveProperty('html');
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(json.trace.promptHash).toMatch(/^[0-9a-f]+$/);
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('returns errorCode unauthorized with a secret-free trace', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'unauthorized' }), sink)
		);
		const { status, json } = await postLetter({
			application: applicationWith({}),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(422);
		expect(json.errorCode).toBe('unauthorized');
		expect(json).not.toHaveProperty('html');
		expect(json.fallbackReason).toBe('error');
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('returns errorCode invalid_json when the body is not JSON', async () => {
		const { status, json } = await postLetter('not-json{');
		expect(status).toBe(400);
		expect(json).toMatchObject({
			ok: false,
			code: 'invalid_json',
			errorCode: 'invalid_json'
		});
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	describe('real HTTP 429 from adapters', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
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

		it('OpenAI-compatible 429 returns errorCode rate_limited and fallbackReason error', async () => {
			stubHttp429();
			vi.mocked(resolveProvider).mockReturnValue(
				createOpenAiProvider({ apiKey: TEST_API_KEY, model: 'gpt-4.1-mini' })
			);
			const { status, json } = await postLetter({
				application: applicationWith({}),
				profile,
				connection: readyConnection()
			});
			expect(status).toBe(422);
			expect(json).not.toHaveProperty('html');
			expect(json.fallbackReason).toBe('error');
			expect(json.errorCode).toBe('rate_limited');
		});

		it('Gemini 429 returns errorCode rate_limited and fallbackReason error', async () => {
			stubHttp429();
			vi.mocked(resolveProvider).mockReturnValue(
				createGeminiProvider({ apiKey: TEST_API_KEY, model: 'gemini-flash-latest' })
			);
			const { status, json } = await postLetter({
				application: applicationWith({}),
				profile,
				connection: readyConnection()
			});
			expect(status).toBe(422);
			expect(json).not.toHaveProperty('html');
			expect(json.fallbackReason).toBe('error');
			expect(json.errorCode).toBe('rate_limited');
		});

		it('Ollama 429 returns errorCode rate_limited and fallbackReason error', async () => {
			stubHttp429();
			vi.mocked(resolveProvider).mockReturnValue(createOllamaProvider({ model: 'llama3.2' }));
			const { status, json } = await postLetter({
				application: applicationWith({}),
				profile,
				connection: readyConnection()
			});
			expect(status).toBe(422);
			expect(json).not.toHaveProperty('html');
			expect(json.fallbackReason).toBe('error');
			expect(json.errorCode).toBe('rate_limited');
		});
	});
});
