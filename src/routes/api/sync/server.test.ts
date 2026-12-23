import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { createApplication, emptyJobTarget } from '$lib/domain/application';
import { GET, PUT } from './+server';
import type { RequestEvent } from './$types';
import { SYNC_BODY_LIMIT } from '$lib/db/sync-boundary';

const db = vi.hoisted(() => ({
	enabled: vi.fn(() => true),
	load: vi.fn(async () => ({ ok: true, profile: null })),
	loadProfiles: vi.fn(async () => ({})),
	saveProfiles: vi.fn(async () => {}),
	upsert: vi.fn(async () => ({ ok: true })),
	ensure: vi.fn(async () => {})
}));
vi.mock('$lib/db/sync', () => ({
	isDbEnabled: db.enabled,
	loadSyncedState: db.load,
	upsertSyncedState: db.upsert
}));
vi.mock('$lib/db/profile-slots', () => ({
	loadMirroredProfiles: db.loadProfiles,
	saveMirroredProfiles: db.saveProfiles
}));
vi.mock('$lib/db/client', () => ({ getDb: () => ({}), ensureSchema: db.ensure }));

const url = new URL('http://127.0.0.1:4317/api/sync?deviceId=fixture-1');
function event(
	method = 'GET',
	body?: string,
	headers: Record<string, string> = {},
	peer = '127.0.0.1'
) {
	return {
		url,
		request: new Request(url, {
			method,
			body,
			headers: { host: url.host, 'content-type': 'application/json', ...headers }
		}),
		getClientAddress: () => peer
	} as RequestEvent;
}
beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe('private durable mirror boundary', () => {
	it.each([
		[{ host: 'other.example' }, '127.0.0.1'],
		[{ origin: 'http://other.example' }, '127.0.0.1'],
		[{ 'sec-fetch-site': 'same-site' }, '127.0.0.1'],
		[{ forwarded: 'for=127.0.0.1' }, '127.0.0.1'],
		[{ 'x-forwarded-for': '127.0.0.1' }, '127.0.0.1'],
		[{}, '192.0.2.1']
	] as const)('rejects foreign or proxied access (%j, %s)', async (headers, peer) => {
		expect((await GET(event('GET', undefined, headers, peer))).status).toBe(403);
		expect((await PUT(event('PUT', '{"deviceId":"fixture-1"}', headers, peer))).status).toBe(403);
		expect(db.load).not.toHaveBeenCalled();
		expect(db.upsert).not.toHaveBeenCalled();
	});
	it('accepts actual loopback and never caches restored state', async () => {
		const response = await GET(event('GET', undefined, { origin: url.origin }, '::ffff:127.0.0.1'));
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(db.load).toHaveBeenCalledWith('fixture-1');
	});
	it.each([
		null,
		[],
		{ deviceId: 1 },
		{ deviceId: 'bad id' },
		{ deviceId: 'fixture', profile: 1 },
		{ deviceId: 'fixture', applications: [{}] },
		{ deviceId: 'fixture', prefs: { customBlank: {} } },
		{ deviceId: 'fixture', connectionPublic: { kind: 'manual' } }
	])('rejects invalid payload %j before any write', async (body) => {
		expect((await PUT(event('PUT', JSON.stringify(body)))).status).toBe(400);
		expect(db.saveProfiles).not.toHaveBeenCalled();
		expect(db.upsert).not.toHaveBeenCalled();
	});
	it('validates all buckets before persisting a valid profile slot', async () => {
		const body = { deviceId: 'fixture', profiles: { en: emptyProfile() }, applications: [null] };
		expect((await PUT(event('PUT', JSON.stringify(body)))).status).toBe(400);
		expect(db.saveProfiles).not.toHaveBeenCalled();
		expect(db.upsert).not.toHaveBeenCalled();
	});
	it('rejects explicit secrets and strips unknown connection fields', async () => {
		const connectionPublic = { kind: 'api', provider: 'openai', status: 'ready' };
		expect(
			(
				await PUT(
					event(
						'PUT',
						JSON.stringify({
							deviceId: 'fixture',
							connectionPublic: { ...connectionPublic, apiKey: '' }
						})
					)
				)
			).status
		).toBe(400);
		expect(db.upsert).not.toHaveBeenCalled();
		expect(
			(
				await PUT(
					event(
						'PUT',
						JSON.stringify({
							deviceId: 'fixture',
							connectionPublic: { ...connectionPublic, extraCredential: 'fixture' }
						})
					)
				)
			).status
		).toBe(200);
		expect(db.upsert).toHaveBeenCalledWith(
			expect.objectContaining({
				connectionPublic: expect.not.objectContaining({ extraCredential: 'fixture' })
			})
		);
	});
	it('round-trips valid profile, application and preferences', async () => {
		const profile = emptyProfile();
		const applications = [createApplication({ job: emptyJobTarget(), outputs: ['cv'] })];
		const body = {
			deviceId: 'dev-1',
			profile,
			applications,
			prefs: { preferredCvTemplateId: 'harvard' }
		};
		expect((await PUT(event('PUT', JSON.stringify(body)))).status).toBe(200);
		expect(db.upsert).toHaveBeenCalledWith(expect.objectContaining(body));
	});
	it('rejects over-limit declared body', async () => {
		expect(
			(await PUT(event('PUT', '{}', { 'content-length': String(SYNC_BODY_LIMIT + 1) }))).status
		).toBe(413);
		expect(db.upsert).not.toHaveBeenCalled();
	});
	it('does not leak database error details', async () => {
		db.load.mockRejectedValueOnce(new Error('fixture-private-db-url'));
		const response = await GET(event());
		expect(response.status).toBe(503);
		expect(await response.text()).not.toContain('fixture-private-db-url');
	});
	it('cancels a stalled body and never writes', async () => {
		vi.useFakeTimers();
		const cancel = vi.fn();
		const body = new ReadableStream({ cancel });
		const request = new Request(url, {
			method: 'PUT',
			headers: { host: url.host, 'content-type': 'application/json' },
			body,
			duplex: 'half'
		} as RequestInit);
		const pending = PUT({ ...event('PUT', '{}'), request });
		await vi.advanceTimersByTimeAsync(15_001);
		expect((await pending).status).toBe(408);
		expect(cancel).toHaveBeenCalled();
		expect(db.upsert).not.toHaveBeenCalled();
	});
});
