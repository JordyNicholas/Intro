import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOpenAiProvider, createOpenRouterProvider } from './openai-compatible';

describe('openai-compatible providers', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('OpenAI posts to /v1/chat/completions with Bearer auth', async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				choices: [{ message: { content: '{"ok":true}' } }]
			})
		});
		vi.stubGlobal('fetch', fetchMock);

		const provider = createOpenAiProvider({
			apiKey: 'sk-test',
			model: 'gpt-4.1-mini'
		});
		const result = await provider.completeJson<{ ok: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object', properties: { ok: { type: 'boolean' } } }
		});

		expect(result.ok).toBe(true);
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe('https://api.openai.com/v1/chat/completions');
		const headers = init.headers as Record<string, string>;
		expect(headers.Authorization).toBe('Bearer sk-test');
		const body = JSON.parse(String(init.body)) as {
			model: string;
			response_format: { type: string };
		};
		expect(body.model).toBe('gpt-4.1-mini');
		expect(body.response_format.type).toBe('json_object');
	});

	it('OpenRouter uses openrouter base and attribution headers', async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				choices: [{ message: { content: '{"ok":true}' } }]
			})
		});
		vi.stubGlobal('fetch', fetchMock);

		const provider = createOpenRouterProvider({
			apiKey: 'or-test',
			model: 'openai/gpt-4.1-mini'
		});
		await provider.completeJson({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object' }
		});

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
		const headers = init.headers as Record<string, string>;
		expect(headers.Authorization).toBe('Bearer or-test');
		expect(headers['HTTP-Referer']).toBe('https://intro.app');
		expect(headers['X-Title']).toBe('Intro');
	});

	it('maps 401 to unauthorized', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: false,
				status: 401,
				text: async () => 'bad key'
			})
		);
		const provider = createOpenAiProvider({ apiKey: 'bad', model: 'gpt-4.1-mini' });
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'x' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'unauthorized' });
	});

	it('maps HTTP 429 to rate_limited', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: false,
				status: 429,
				text: async () => 'Too Many Requests'
			})
		);
		const provider = createOpenAiProvider({ apiKey: 'sk-test', model: 'gpt-4.1-mini' });
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'x' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'rate_limited' });
	});
});
