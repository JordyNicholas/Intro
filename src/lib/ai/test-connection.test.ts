import { describe, expect, it } from 'vitest';
import { createNoopProvider } from './noop';
import {
	coercePingPayload,
	formatTestDetail,
	isConnectionPingOk,
	parseConnectionPing,
	testConnection
} from './test-connection';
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

describe('connection ping helpers', () => {
	it('parses unquoted keys, fences, and surrounding prose', () => {
		expect(isConnectionPingOk(parseConnectionPing('{ok:true}'))).toBe(true);
		expect(isConnectionPingOk(parseConnectionPing("{'ok':true}"))).toBe(true);
		expect(isConnectionPingOk(parseConnectionPing('```json\n{ok:true}\n```'))).toBe(true);
		expect(isConnectionPingOk(parseConnectionPing('Sure, here you go:\n{ok:true}\nThanks.'))).toBe(
			true
		);
	});

	it('rejects {"ok":false} and garbage', () => {
		expect(isConnectionPingOk(parseConnectionPing('{"ok":false}'))).toBe(false);
		expect(isConnectionPingOk(parseConnectionPing('{ok:false}'))).toBe(false);
		expect(() => parseConnectionPing('not json at all')).toThrow(/JSON/);
		expect(() => parseConnectionPing('```json\ngarbage\n```')).toThrow(/JSON/);
	});

	it('accepts only boolean ok === true', () => {
		expect(isConnectionPingOk({ ok: true })).toBe(true);
		expect(isConnectionPingOk({ ok: 'true' })).toBe(false);
		expect(isConnectionPingOk({ ok: 1 })).toBe(false);
		expect(isConnectionPingOk({ ok: false })).toBe(false);
		expect(isConnectionPingOk({ type: 'result', result: '{"ok":true}' })).toBe(false);
	});

	it('coerces Cursor envelopes into the inner payload', () => {
		expect(
			coercePingPayload({
				type: 'result',
				is_error: false,
				result: '{"ok":true}'
			})
		).toEqual({ ok: true });
		expect(
			coercePingPayload({
				type: 'result',
				is_error: false,
				result: '{ok:true}'
			})
		).toEqual({ ok: true });
	});

	it('formats detail for the wizard', () => {
		expect(formatTestDetail({ ok: false, reason: 'nope' })).toContain('"ok": false');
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
