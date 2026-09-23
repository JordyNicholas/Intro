import { describe, expect, it } from 'vitest';
import { buildCliJsonPrompt, createCliProvider, exampleJsonFromSchema } from './cli-provider';

describe('exampleJsonFromSchema', () => {
	it('builds a ping example from the connection_test schema', () => {
		expect(
			exampleJsonFromSchema({
				type: 'object',
				properties: { ok: { type: 'boolean' } },
				required: ['ok']
			})
		).toEqual({ ok: true });
	});
});

describe('buildCliJsonPrompt', () => {
	it('asks for an example object instead of dumping JSON Schema', () => {
		const prompt = buildCliJsonPrompt({
			messages: [
				{ role: 'system', content: 'You are a connection probe.' },
				{ role: 'user', content: '{"instruction":"Reply with exactly {\\"ok\\":true}"}' }
			],
			schema: {
				type: 'object',
				properties: { ok: { type: 'boolean' } },
				required: ['ok']
			}
		});
		expect(prompt).toContain('{"ok":true}');
		expect(prompt).not.toMatch(/JSON Schema/i);
		expect(prompt).not.toContain('"type":"object"');
	});
});

describe('createCliProvider', () => {
	it('blocks cursor CLIs without allowExternal', async () => {
		const provider = createCliProvider({ id: 'cursor-agent' });
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'hi' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'external_blocked' });
	});

	it('parses JSON from the injected invoke', async () => {
		const provider = createCliProvider({
			id: 'custom-cli',
			allowExternal: true,
			invoke: async () => '{"ok":true,"value":42}'
		});
		const result = await provider.completeJson<{ ok: boolean; value: number }>({
			messages: [{ role: 'user', content: 'hi' }],
			schema: { type: 'object' }
		});
		expect(result).toEqual({ ok: true, value: 42 });
	});

	it('surfaces invoke failures with code', async () => {
		const provider = createCliProvider({
			id: 'custom-cli',
			invoke: async () => {
				throw Object.assign(new Error('nope'), { code: 'unreachable' });
			}
		});
		await expect(
			provider.completeJson({
				messages: [{ role: 'user', content: 'hi' }],
				schema: { type: 'object' }
			})
		).rejects.toMatchObject({ code: 'unreachable' });
	});
});
