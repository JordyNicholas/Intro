import { withReviewedFit } from '$lib/testing/fit-review';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiConnection, CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { resolveProvider } from '$lib/ai/registry';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn()
}));

const TEST_API_KEY = 'TEST_KEY_NOT_REAL';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Acme Cloud hiring Platform Engineer',
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	keywords: ['platform']
};

const profile = emptyProfile({
	identity: { fullName: 'Jordan Example', headline: 'Platform Engineer' },
	experience: [
		{
			id: 'e1',
			company: 'Acme Cloud',
			title: 'SWE',
			bullets: ['Shipped the billing API in TypeScript']
		}
	],
	skills: ['TypeScript']
});

const briefing: CompanyBriefing = {
	summary: 'Acme Cloud builds data platforms.',
	themes: ['platforms'],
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
		outputs: ['letter'],
		letterTemplateId: 'harvard-mcs',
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

async function postRevise(body: unknown) {
	const request = new Request('http://localhost/api/revise', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const response = await POST({ request } as never);
	return { status: response.status, json: await response.json() };
}

describe('POST /api/revise', () => {
	beforeEach(() => {
		vi.mocked(resolveProvider).mockReset();
	});

	it('returns errorCode timeout and a trace whose promptHash matches buildPrompt', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'timeout' }), sink)
		);
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			documentKind: 'letter',
			selectedText: 'I enjoy building reliable systems at Acme Cloud.'
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			via: 'unchanged',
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
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			documentKind: 'letter',
			selectedText: 'I enjoy building reliable systems at Acme Cloud.'
		});
		expect(status).toBe(200);
		expect(json.errorCode).toBe('unauthorized');
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	const selectedText = 'I enjoy building reliable systems at Acme Cloud.';

	it.each([
		['absent', undefined],
		['null', null],
		['Manual', { kind: 'manual', provider: 'manual', status: 'manual' }],
		['test adapter', { kind: 'api', provider: 'noop', status: 'ready' }],
		['unknown provider', { kind: 'api', provider: 'unknown', status: 'ready' }],
		['unknown kind', { kind: 'other', provider: 'openai', status: 'ready' }],
		['unready', { ...readyConnection(), status: 'needs_setup' }]
	])(
		'rejects %s connections without publishing original text as a proposal',
		async (_label, connection) => {
			const { status, json } = await postRevise({
				application: applicationWith(),
				profile,
				connection,
				selectedText
			});
			expect(status).toBe(409);
			expect(json).toMatchObject({ ok: false, code: 'ai_provider_required' });
			expect(json).not.toHaveProperty('text');
			expect(json).not.toHaveProperty('draftApproval');
			expect(resolveProvider).not.toHaveBeenCalled();
		}
	);

	it('rejects a ready connection whose provider cannot be resolved', async () => {
		vi.mocked(resolveProvider).mockReturnValue(null);
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			selectedText
		});
		expect(status).toBe(409);
		expect(json).toMatchObject({ ok: false, code: 'ai_provider_required' });
		expect(json).not.toHaveProperty('text');
		expect(resolveProvider).toHaveBeenCalledOnce();
	});

	it('does not offer a Shorten proposal that is not shorter than the selection', async () => {
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			completeJson: async <T>() =>
				({
					text: 'I am enthusiastic about building reliable systems at Acme Cloud.'
				}) as T
		});
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			documentKind: 'letter',
			action: 'shorten',
			selectedText
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({ ok: true, via: 'unchanged', text: selectedText });
	});

	it('passes Shorten intent into the prompt and accepts a valid shorter suggestion', async () => {
		const text = 'I build reliable systems at Acme Cloud.';
		let action: unknown;
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			async completeJson<T>(req: CompleteJsonInput): Promise<T> {
				action = JSON.parse(req.messages[1].content).action;
				return { text } as T;
			}
		});
		const application = applicationWith();
		const { status, json } = await postRevise({
			application,
			profile,
			connection: readyConnection(),
			documentKind: 'letter',
			action: 'shorten',
			selectedText
		});
		expect(status).toBe(200);
		expect(action).toBe('shorten');
		expect(json).toMatchObject({ ok: true, via: 'llm', text });
		expect(json.draftApproval).toEqual({
			version: 1,
			applicationId: application.id,
			fingerprint: expect.stringMatching(/^draft-approval-v1:[a-f0-9]{64}$/)
		});
	});

	it('rejects unsupported actions before contacting the provider', async () => {
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			action: 'arbitrary',
			selectedText
		});
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'invalid_rewrite_action' });
		expect(resolveProvider).not.toHaveBeenCalled();
	});

	it.each([
		['null result', null],
		['non-text result', { text: 123 }],
		['unexpected fields', { text: selectedText, extra: 'not part of the response' }],
		['multiple paragraphs', { text: selectedText + '\n\n' + selectedText }],
		['Unicode line separator', { text: selectedText + '\u2028' + selectedText }],
		['overlong result', { text: (selectedText + ' ').repeat(30) }],
		['fenced result', { text: '``` ' + selectedText + ' ```' }]
	])('keeps the original when the provider returns %s', async (_label, output) => {
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			completeJson: async <T>() => output as T
		});
		const { status, json } = await postRevise({
			application: applicationWith(),
			profile,
			connection: readyConnection(),
			documentKind: 'letter',
			selectedText
		});
		expect(status).toBe(200);
		expect(json).toMatchObject({
			ok: true,
			text: selectedText,
			via: 'unchanged',
			errorCode: 'schema_invalid',
			trace: { via: 'unchanged', errorCode: 'schema_invalid' }
		});
		expect(JSON.stringify(json)).not.toContain('not part of the response');
	});

	it('returns errorCode invalid_json when the body is not JSON', async () => {
		const { status, json } = await postRevise('not-json{');
		expect(status).toBe(400);
		expect(json).toMatchObject({
			ok: false,
			code: 'invalid_json',
			errorCode: 'invalid_json'
		});
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});
});
