import { describe, expect, it } from 'vitest';
import { createCliProvider } from './cli-provider';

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
