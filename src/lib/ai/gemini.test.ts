import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGeminiProvider } from './gemini';

describe('createGeminiProvider', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('calls generateContent like Google AI Studio (header key, no ?key=)', async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }]
			})
		});
		vi.stubGlobal('fetch', fetchMock);

		const provider = createGeminiProvider({
			apiKey: 'test-key',
			model: 'gemini-flash-latest'
		});
		const result = await provider.completeJson<{ ok: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: { type: 'object', properties: { ok: { type: 'boolean' } } }
		});

		expect(result.ok).toBe(true);
		expect(fetchMock).toHaveBeenCalledOnce();
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toBe(
			'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent'
		);
		expect(url).not.toContain('key=');
		const headers = init.headers as Record<string, string>;
		expect(headers['X-goog-api-key']).toBe('test-key');
		expect(headers['Content-Type']).toBe('application/json');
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
		const provider = createGeminiProvider({
			apiKey: 'test-key',
			model: 'gemini-flash-latest'
		});
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'x' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'rate_limited' });
	});
});
