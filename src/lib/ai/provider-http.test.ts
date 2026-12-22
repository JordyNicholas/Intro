import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiConnection, CompleteJsonInput } from '$lib/domain/ai-connection';
import { createGeminiProvider } from './gemini';
import { createOpenAiProvider, createOpenRouterProvider } from './openai-compatible';
import { createOllamaProvider, listOllamaModels } from './ollama';
import { resolveProvider } from './registry';
import { formatTestDetail, testConnection } from './test-connection';
import { validApiBaseUrl } from './provider-http';
import { publicConnection } from './secret-vault';
import { GET as ollamaModelsRoute } from '../../routes/api/ai/ollama-models/+server';

const apiKey = 'fixture-key+not-real/123456';
const input: CompleteJsonInput = {
	messages: [{ role: 'user', content: 'Synthetic profile marker' }],
	schema: { type: 'object' }
};
const options = { apiKey, model: 'fixture-model' };
const connection: AiConnection = { ...options, kind: 'api', provider: 'openai', status: 'ready' };
const servers: Server[] = [];

async function fixture(handler: (req: IncomingMessage, res: ServerResponse) => void) {
	const server = createServer(handler);
	servers.push(server);
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
	vi.unstubAllGlobals();
	await Promise.all(
		servers.splice(0).map((server) => {
			server.closeAllConnections();
			return new Promise<void>((resolve) => server.close(() => resolve()));
		})
	);
});

describe('explicit provider destinations', () => {
	it.each([307, 308])(
		'does not forward provider requests to another origin on HTTP %i',
		async (status) => {
			let destinationCalls = 0;
			const destination = await fixture((_req, res) => {
				destinationCalls++;
				res.end('{}');
			});
			const observed: { path: string; auth?: string; gemini?: string; body: string }[] = [];
			const endpoint = await fixture((req, res) => {
				let body = '';
				req.setEncoding('utf8');
				req.on('data', (chunk) => (body += chunk));
				req.on('end', () => {
					observed.push({
						path: req.url!,
						auth: req.headers.authorization,
						gemini: req.headers['x-goog-api-key'] as string | undefined,
						body
					});
					res.writeHead(status, { Location: destination + '/unexpected' }).end();
				});
			});
			for (const provider of [
				createGeminiProvider({ ...options, baseUrl: endpoint }),
				createOpenAiProvider({ ...options, baseUrl: endpoint }),
				createOpenRouterProvider({ ...options, baseUrl: endpoint }),
				createOllamaProvider({ model: options.model, endpoint })
			]) {
				await expect(provider.completeJson(input)).rejects.toMatchObject({ code: 'unreachable' });
			}
			await expect(listOllamaModels(endpoint)).rejects.toMatchObject({ code: 'unreachable' });
			expect(destinationCalls).toBe(0);
			expect(observed.map((item) => item.path)).toEqual([
				'/models/fixture-model:generateContent',
				'/chat/completions',
				'/chat/completions',
				'/api/chat',
				'/api/tags'
			]);
			expect(observed[0]?.gemini).toBe(apiKey);
			expect(observed[1]?.auth).toBe(`Bearer ${apiKey}`);
			expect(observed[2]?.auth).toBe(`Bearer ${apiKey}`);
			for (const item of observed.slice(0, 4))
				expect(item.body).toContain('Synthetic profile marker');
		}
	);

	it('rejects same-origin redirects but permits the explicitly configured custom path', async () => {
		const calls: string[] = [];
		const endpoint = await fixture((req, res) => {
			calls.push(req.url!);
			req.resume();
			if (req.url === '/redirect/chat/completions')
				res.writeHead(302, { Location: '/v1/chat/completions' }).end();
			else
				res
					.setHeader('Content-Type', 'application/json')
					.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }));
		});
		await expect(
			createOpenAiProvider({ ...options, baseUrl: endpoint + '/redirect' }).completeJson(input)
		).rejects.toMatchObject({ code: 'unreachable' });
		await expect(
			createOpenAiProvider({ ...options, baseUrl: endpoint + '/v1/' }).completeJson(input)
		).resolves.toEqual({ ok: true });
		expect(calls).toEqual(['/redirect/chat/completions', '/v1/chat/completions']);
	});

	it.each([
		'file:///tmp/fixture',
		'http:///example.test/v1',
		'https://user:fixture@example.test/v1',
		'https://example.test/v1?token=fixture',
		'https://example.test/v1#fragment',
		'https://example.test/v1?',
		'https://example.test\\v1',
		'https://example.test/v1/' + encodeURIComponent(apiKey)
	])('rejects invalid API destination before a runtime request (%s)', async (baseUrl) => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		expect(validApiBaseUrl(baseUrl, apiKey)).toBe(false);
		expect(resolveProvider({ ...connection, baseUrl })).toBeNull();
		expect(publicConnection({ ...connection, baseUrl })).toMatchObject({ status: 'needs_setup' });
		expect(publicConnection({ ...connection, baseUrl })).not.toHaveProperty('baseUrl');
		await expect(
			createOpenAiProvider({ ...options, baseUrl }).completeJson(input)
		).rejects.toMatchObject({ code: 'invalid_url' });
		await expect(
			createGeminiProvider({ ...options, baseUrl }).completeJson(input)
		).rejects.toMatchObject({ code: 'invalid_url' });
		await expect(testConnection({ ...connection, baseUrl })).resolves.toMatchObject({
			ok: false,
			code: 'invalid_url'
		});
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('rejects credential-bearing local endpoints including the model-list route', async () => {
		const endpoint = 'http://user:fixture@127.0.0.1:11434';
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		const local: AiConnection = {
			kind: 'local',
			provider: 'ollama',
			model: options.model,
			status: 'ready',
			endpoint
		};
		expect(resolveProvider(local)).toBeNull();
		expect(publicConnection(local)).not.toHaveProperty('endpoint');
		await expect(
			createOllamaProvider({ model: options.model, endpoint }).completeJson(input)
		).rejects.toMatchObject({ code: 'invalid_url' });
		await expect(listOllamaModels(endpoint)).rejects.toMatchObject({ code: 'invalid_url' });
		await expect(testConnection(local)).resolves.toMatchObject({ ok: false, code: 'invalid_url' });
		const url = new URL('http://localhost/api/ai/ollama-models');
		url.searchParams.set('endpoint', endpoint);
		const result = await ollamaModelsRoute({ url } as Parameters<typeof ollamaModelsRoute>[0]);
		expect(result.status).toBe(400);
		expect(await result.text()).not.toContain(endpoint);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe('provider diagnostics', () => {
	it.each([401, 429, 503])(
		'keeps HTTP %i status without returning the provider body',
		async (status) => {
			const fetchMock = vi
				.fn()
				.mockImplementation(
					async () => new Response(`Synthetic private payload: ${apiKey}`, { status })
				);
			vi.stubGlobal('fetch', fetchMock);
			for (const provider of ['openai', 'openrouter', 'gemini']) {
				const result = await testConnection({ ...connection, provider });
				expect(result).toMatchObject({
					ok: false,
					code: status === 401 ? 'unauthorized' : status === 429 ? 'rate_limited' : 'unreachable'
				});
				expect(JSON.stringify(result)).not.toContain(apiKey);
				expect(JSON.stringify(result)).not.toContain('Synthetic private payload');
			}
			expect(fetchMock.mock.calls.every(([, init]) => init.redirect === 'error')).toBe(true);
		}
	);

	it('redacts known credentials before truncating structured ping diagnostics', async () => {
		const raw = { ok: false, reason: 'a'.repeat(1150) + apiKey + encodeURIComponent(apiKey) };
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValue(
					Response.json({ choices: [{ message: { content: JSON.stringify(raw) } }] })
				)
		);
		const result = await testConnection(connection);
		expect(result).toMatchObject({ ok: false, code: 'invalid_json' });
		if (result.ok) throw new Error('Unexpected ping success');
		expect(result.detail).toContain('[redacted]');
		expect(result.detail).not.toContain('fixture-key+');
		expect(formatTestDetail('012345' + apiKey, 15, apiKey)).toBe('012345[redacted…');
	});

	it('strips known secret echoes from malformed model output before JSON repair and diagnostic display', async () => {
		const fetchMock = vi.fn().mockImplementation(async () =>
			Response.json({
				choices: [{ message: { content: `not JSON ${apiKey} ${encodeURIComponent(apiKey)}` } }]
			})
		);
		vi.stubGlobal('fetch', fetchMock);
		const result = await testConnection(connection);
		expect(result).toMatchObject({ ok: false, code: 'schema_invalid' });
		expect(JSON.stringify(result)).not.toContain(apiKey);
		expect(JSON.stringify(result)).not.toContain(encodeURIComponent(apiKey));
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[1]?.[1].body).not.toContain(apiKey);
		expect(fetchMock.mock.calls[1]?.[1].body).not.toContain(encodeURIComponent(apiKey));
	});

	it('does not expose raw network and envelope parse errors', async () => {
		const fetchMock = vi.fn().mockRejectedValue(new Error(`network error ${apiKey}`));
		vi.stubGlobal('fetch', fetchMock);
		const unreachable = await testConnection(connection);
		expect(unreachable).toMatchObject({ ok: false, code: 'unreachable' });
		expect(JSON.stringify(unreachable)).not.toContain(apiKey);
		fetchMock.mockImplementation(async () => new Response(`invalid envelope ${apiKey}`));
		const invalid = await testConnection(connection);
		expect(invalid).toMatchObject({ ok: false, code: 'schema_invalid' });
		expect(JSON.stringify(invalid)).not.toContain(apiKey);
	});

	it('preserves caller abort and timeout classification', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url, init: RequestInit) =>
					new Promise((_resolve, reject) => {
						if (init.signal?.aborted) reject(new DOMException('aborted', 'AbortError'));
						else
							init.signal?.addEventListener(
								'abort',
								() => reject(new DOMException('aborted', 'AbortError')),
								{ once: true }
							);
					})
			)
		);
		const provider = createGeminiProvider(options);
		const controller = new AbortController();
		const pending = provider.completeJson({ ...input, signal: controller.signal });
		controller.abort();
		await expect(pending).rejects.toMatchObject({ code: 'aborted' });
		await expect(provider.completeJson({ ...input, timeoutMs: 10 })).rejects.toMatchObject({
			code: 'timeout'
		});
	});
});
