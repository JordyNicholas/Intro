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
});
