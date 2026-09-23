import { describe, expect, it } from 'vitest';
import { createNoopProvider } from './noop';
import { testConnection } from './test-connection';
import type { AiConnection } from '$lib/domain/ai-connection';

describe('noop provider', () => {
	it('returns ok for ping schema', async () => {
		const provider = createNoopProvider();
		const result = await provider.completeJson<{ ok: boolean }>({
			messages: [{ role: 'user', content: 'ping' }],
			schema: {
				type: 'object',
				properties: { ok: { type: 'boolean' } }
			}
		});
		expect(result.ok).toBe(true);
	});
});

describe('testConnection', () => {
	it('accepts manual kind', async () => {
		const connection: AiConnection = {
			kind: 'manual',
			provider: 'manual',
			status: 'manual'
		};
		const result = await testConnection(connection);
		expect(result.ok).toBe(true);
	});

	it('blocks CLI in browser runtime', async () => {
		const connection: AiConnection = {
			kind: 'cli',
			provider: 'cursor-cli',
			status: 'needs_setup'
		};
		const result = await testConnection(connection);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.code).toBe('external_blocked');
	});

	it('uses noop when provider is noop', async () => {
		const connection: AiConnection = {
			kind: 'api',
			provider: 'noop',
			model: 'fixture',
			status: 'needs_setup'
		};
		const result = await testConnection(connection);
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.model).toBe('fixture');
	});

	it('requires api key for openai', async () => {
		const result = await testConnection({
			kind: 'api',
			provider: 'openai',
			model: 'gpt-4.1-mini',
			status: 'needs_setup'
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.code).toBe('unauthorized');
	});
});
