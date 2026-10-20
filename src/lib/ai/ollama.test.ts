import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOllamaProvider, listOllamaModels, ollamaModelAvailable } from './ollama';

describe('ollama provider', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('posts to /api/chat with format json', async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({ message: { content: '{"ok":true}' } })
		});
		vi.stubGlobal('fetch', fetchMock);

		const provider = createOllamaProvider({ model: 'llama3.2' });
		const result = await provider.completeJson<{ ok: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object', properties: { ok: { type: 'boolean' } } }
		});

		expect(result.ok).toBe(true);
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe('http://127.0.0.1:11434/api/chat');
		const body = JSON.parse(String(init.body)) as {
			model: string;
			format: string;
			stream: boolean;
		};
		expect(body.model).toBe('llama3.2');
		expect(body.format).toBe('json');
		expect(body.stream).toBe(false);
	});

	it('listOllamaModels reads /api/tags', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: true,
				json: async () => ({
					models: [{ name: 'llama3.2:latest' }, { name: 'mistral' }]
				})
			})
		);
		const { names } = await listOllamaModels('http://127.0.0.1:11434');
		expect(names).toEqual(['llama3.2:latest', 'mistral']);
		expect(ollamaModelAvailable(names, 'llama3.2')).toBe(true);
		expect(ollamaModelAvailable(names, 'missing')).toBe(false);
	});

	it('maps missing model to model_not_found', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue({
				ok: false,
				status: 404,
				text: async () => 'not found'
			})
		);
		const provider = createOllamaProvider({ model: 'nope' });
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'x' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'model_not_found' });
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
		const provider = createOllamaProvider({ model: 'llama3.2' });
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'x' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'rate_limited' });
	});
});
