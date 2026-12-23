import { profileStorageKey } from '$lib/profile/slots';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { STORAGE_KEY } from '$lib/domain/ai-connection';
import { APPLICATIONS_STORAGE_KEY } from '$lib/domain/application';
import { PROFILE_STORAGE_KEY, emptyProfile } from '$lib/domain/profile';
import { CUSTOM_TEMPLATE_STORAGE_KEY, PREFERRED_TEMPLATE_STORAGE_KEY } from '$lib/domain/template';
import { PREFERRED_LETTER_TEMPLATE_STORAGE_KEY } from '$lib/domain/letter-template';

vi.mock('$app/environment', () => ({ browser: true }));

const { hydrateFromMirrorIfEmpty, mirrorSync } = await import('./mirror-client');

const memory: Record<string, string> = {};

describe('hydrateFromMirrorIfEmpty', () => {
	beforeEach(() => {
		for (const k of Object.keys(memory)) delete memory[k];
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => memory[k] ?? null,
			setItem: (k: string, v: string) => {
				memory[k] = v;
			},
			removeItem: (k: string) => {
				delete memory[k];
			}
		});
		vi.stubGlobal('fetch', vi.fn());
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('fills empty local buckets from GET /api/sync', async () => {
		memory['intro-device-id-v1'] = 'dev-1';
		const fetchMock = vi.mocked(fetch);
		fetchMock.mockResolvedValue(
			new Response(
				JSON.stringify({
					ok: true,
					profile: { identity: { fullName: 'Ada' }, updatedAt: '2026-01-01' },
					applications: [{ id: 'a1', label: 'Role' }],
					connectionPublic: {
						kind: 'manual',
						provider: 'manual',
						status: 'manual',
						apiKey: 'should-strip'
					}
				}),
				{ status: 200 }
			)
		);

		const result = await hydrateFromMirrorIfEmpty();
		expect(result.hydrated).toBe(true);
		expect(result.fields).toEqual(['profile', 'applications', 'connection']);
		expect(JSON.parse(memory[PROFILE_STORAGE_KEY]!).identity.fullName).toBe('Ada');
		expect(JSON.parse(memory[APPLICATIONS_STORAGE_KEY]!)).toHaveLength(1);
		const conn = JSON.parse(memory[STORAGE_KEY]!);
		expect(conn.kind).toBe('manual');
		expect(conn.apiKey).toBeUndefined();
	});

	it('sends only explicit public connection metadata even if handed a synthetic credential', () => {
		vi.mocked(fetch).mockResolvedValue(new Response('{}'));
		mirrorSync({
			connectionPublic: {
				kind: 'api',
				provider: 'openai',
				status: 'ready',
				apiKey: 'fixture-must-not-send',
				unknownSecret: 'fixture-must-not-send'
			} as import('$lib/domain/ai-connection').AiConnection
		});
		const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body));
		expect(body.connectionPublic).toEqual({
			kind: 'api',
			provider: 'openai',
			status: 'ready',
			secretRef: 'session'
		});
		expect(JSON.stringify(body)).not.toContain('fixture-must-not-send');
	});

	it('does not overwrite present local profile', async () => {
		memory['intro-device-id-v1'] = 'dev-1';
		memory[PROFILE_STORAGE_KEY] = JSON.stringify({ identity: { fullName: 'Local' } });
		vi.mocked(fetch).mockResolvedValue(
			new Response(
				JSON.stringify({
					ok: true,
					profile: { identity: { fullName: 'Remote' } },
					applications: null,
					connectionPublic: null
				}),
				{ status: 200 }
			)
		);

		const result = await hydrateFromMirrorIfEmpty();
		expect(result.fields).not.toContain('profile');
		expect(JSON.parse(memory[PROFILE_STORAGE_KEY]!).identity.fullName).toBe('Local');
	});

	it('no-ops when sync is disabled (503)', async () => {
		memory['intro-device-id-v1'] = 'dev-1';
		const response = new Response(JSON.stringify({ ok: false, code: 'db_disabled' }), {
			status: 503
		});
		vi.mocked(fetch).mockResolvedValue(response);
		const result = await hydrateFromMirrorIfEmpty();
		expect(result).toEqual({ hydrated: false, fields: [] });
		expect(response.bodyUsed).toBe(true);
	});

	it('hydrates preferred template prefs when local keys are empty', async () => {
		memory['intro-device-id-v1'] = 'dev-1';
		vi.mocked(fetch).mockResolvedValue(
			new Response(
				JSON.stringify({
					ok: true,
					prefs: {
						preferredCvTemplateId: 'europass-inspired',
						preferredLetterTemplateId: 'classic-us',
						customBlank: { id: 'blank', kind: 'blank', name: 'Blank', sections: ['summary'] }
					}
				}),
				{ status: 200 }
			)
		);

		const result = await hydrateFromMirrorIfEmpty();
		expect(result.fields).toContain('prefs');
		expect(memory[PREFERRED_TEMPLATE_STORAGE_KEY]).toBe('europass-inspired');
		expect(memory[PREFERRED_LETTER_TEMPLATE_STORAGE_KEY]).toBe('classic-us');
		expect(JSON.parse(memory[CUSTOM_TEMPLATE_STORAGE_KEY]!).id).toBe('blank');
	});

	it('hydrates each language without replacing a local tombstone or preceding profile', async () => {
		const pt = emptyProfile({ id: 'pt-mirror' });
		const en = emptyProfile({ id: 'en-mirror' });
		memory[profileStorageKey('en')] = 'null';
		memory[PROFILE_STORAGE_KEY] = '{"id":"legacy"}';
		vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true, profiles: { pt, en } }));
		expect(await hydrateFromMirrorIfEmpty()).toMatchObject({ hydrated: true, fields: ['profile'] });
		expect(JSON.parse(memory[profileStorageKey('pt')]!).id).toBe(pt.id);
		expect(memory[profileStorageKey('en')]).toBe('null');
		expect(memory[PROFILE_STORAGE_KEY]).toBe('{"id":"legacy"}');
	});
});

it('restores legacy Manual metadata with a canonical provider, never an unowned API key', async () => {
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => memory[key] ?? null,
		setItem: (key: string, value: string) => {
			memory[key] = value;
		},
		removeItem: (key: string) => {
			delete memory[key];
		}
	});
	for (const key of Object.keys(memory)) delete memory[key];
	memory['intro-device-id-v1'] = 'fixture-legacy';
	vi.stubGlobal(
		'fetch',
		vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					ok: true,
					connectionPublic: {
						kind: 'manual',
						status: 'manual',
						apiKey: 'fixture-not-for-storage'
					}
				})
			)
		)
	);
	try {
		expect(await hydrateFromMirrorIfEmpty()).toMatchObject({
			hydrated: true,
			fields: ['connection']
		});
		expect(JSON.parse(memory[STORAGE_KEY]!)).toEqual({
			kind: 'manual',
			provider: 'manual',
			status: 'manual'
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('does not mint predictable identifiers without secure randomness', async () => {
	const { getOrCreateDeviceId } = await import('./mirror-client');
	vi.stubGlobal('localStorage', {
		getItem: () => null,
		setItem: vi.fn()
	});
	vi.stubGlobal('crypto', {});
	try {
		expect(getOrCreateDeviceId()).toBeNull();
		expect(localStorage.setItem).not.toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});
