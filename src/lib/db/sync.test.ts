import { loadMirroredProfiles, saveMirroredProfiles } from './profile-slots';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AiConnection } from '$lib/domain/ai-connection';
import { createApplication, emptyJobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import type { CvTemplate } from '$lib/domain/template';
import { getDb, getDbClient } from './client';
import { syncedState } from './schema';
import { loadSyncedState, upsertSyncedState } from './sync';

const root = mkdtempSync(join(tmpdir(), 'intro-sync-'));
const databaseUrl = `file:${join(root, 'sync.db')}`;
const previousDatabaseUrl = process.env.INTRO_DATABASE_URL;

beforeAll(() => {
	process.env.INTRO_DATABASE_URL = databaseUrl;
});

afterAll(() => {
	try {
		getDbClient()?.close();
	} finally {
		if (previousDatabaseUrl === undefined) delete process.env.INTRO_DATABASE_URL;
		else process.env.INTRO_DATABASE_URL = previousDatabaseUrl;
		rmSync(root, { recursive: true, force: true });
	}
});

function nextDeviceId(): string {
	return `dev-${crypto.randomUUID()}`;
}

async function mustLoad(deviceId: string) {
	const result = await loadSyncedState(deviceId);
	expect(result.ok).toBe(true);
	if (!result.ok) throw new Error(result.message);
	return result;
}

const connection: AiConnection = {
	kind: 'api',
	provider: 'openai',
	model: 'gpt-4.1-mini',
	status: 'ready',
	apiKey: 'sk-test-secret',
	secretRef: 'vault:openai'
};

function template(id: string, kind: CvTemplate['kind']): CvTemplate {
	return {
		id,
		name: id,
		kind,
		description: '',
		sections: ['summary'],
		density: 'balanced',
		headingStyle: 'plain'
	};
}

describe('upsertSyncedState / loadSyncedState', () => {
	it('round-trips a payload through upsert and load', async () => {
		const deviceId = nextDeviceId();
		const profile = emptyProfile({
			identity: { fullName: 'Ada Lovelace', email: 'ada@example.com' },
			summary: 'Wrote early algorithms'
		});
		const applications = [
			createApplication({
				job: emptyJobTarget({
					companyName: 'Analytical Engines',
					jobTitle: 'Mathematician'
				}),
				outputs: ['letter']
			})
		];
		const prefs = {
			preferredCvTemplateId: 'europass-inspired',
			preferredLetterTemplateId: 'classic-us',
			customBlank: template('blank', 'blank')
		};

		const saved = await upsertSyncedState({
			deviceId,
			profile,
			applications,
			connectionPublic: connection,
			prefs
		});
		expect(saved).toEqual({ ok: true });

		const loaded = await mustLoad(deviceId);
		expect(loaded.profile).toEqual(JSON.parse(JSON.stringify(profile)));
		expect(loaded.applications).toEqual(JSON.parse(JSON.stringify(applications)));
		expect(loaded.connectionPublic).toEqual({
			kind: 'api',
			provider: 'openai',
			model: 'gpt-4.1-mini',
			status: 'ready',
			secretRef: 'session'
		});
		expect(loaded.connectionPublic).not.toHaveProperty('apiKey');
		expect(loaded.prefs).toEqual(prefs);
		expect(loaded.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	});

	it('replaces fields the payload sends and keeps fields it omits', async () => {
		const deviceId = nextDeviceId();
		const profile = emptyProfile({ identity: { fullName: 'Ada Lovelace' } });
		const applications = [
			createApplication({
				job: emptyJobTarget({
					companyName: 'Analytical Engines',
					jobTitle: 'Mathematician'
				}),
				outputs: ['cv']
			})
		];
		const seeded = await upsertSyncedState({
			deviceId,
			profile,
			applications,
			connectionPublic: connection
		});
		expect(seeded.ok).toBe(true);
		const before = await mustLoad(deviceId);

		const nextProfile = emptyProfile({ identity: { fullName: 'Grace Hopper' } });
		const patched = await upsertSyncedState({ deviceId, profile: nextProfile });
		expect(patched.ok).toBe(true);

		const afterProfile = await mustLoad(deviceId);
		expect(afterProfile.profile).toEqual(JSON.parse(JSON.stringify(nextProfile)));
		expect(afterProfile.applications).toEqual(before.applications);
		expect(afterProfile.connectionPublic).toEqual(before.connectionPublic);
		expect(afterProfile.prefs).toBeNull();
		expect(afterProfile.updatedAt! >= before.updatedAt!).toBe(true);

		const replaced = await upsertSyncedState({ deviceId, applications: [] });
		expect(replaced.ok).toBe(true);
		const afterApps = await mustLoad(deviceId);
		expect(afterApps.applications).toEqual([]);
		expect(afterApps.profile).toEqual(afterProfile.profile);
		expect(afterApps.connectionPublic).toEqual(before.connectionPublic);
	});

	it('round-trips a fit-only application without dropping fit or inventing letter', async () => {
		const deviceId = nextDeviceId();
		const applications = [
			createApplication({
				job: emptyJobTarget({
					companyName: 'Acme Cloud',
					jobTitle: 'Platform Engineer',
					rawText: 'Acme Cloud is hiring a Platform Engineer.'
				}),
				outputs: [],
				fit: true
			})
		];
		applications[0]!.fit = {
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z'
		};
		const saved = await upsertSyncedState({ deviceId, applications });
		expect(saved).toEqual({ ok: true });

		const loaded = await mustLoad(deviceId);
		expect(loaded.applications).toHaveLength(1);
		expect(loaded.applications?.[0]?.outputs).toEqual([]);
		expect(loaded.applications?.[0]?.fit).toEqual({
			enabled: true,
			completedAt: '2026-11-16T12:00:00.000Z'
		});
		expect(JSON.stringify(loaded.applications)).not.toContain('mapResult');
	});

	it('clears a stored blob when the payload sends null', async () => {
		const deviceId = nextDeviceId();
		const profile = emptyProfile({ identity: { fullName: 'Ada Lovelace' } });
		const seeded = await upsertSyncedState({
			deviceId,
			profile,
			applications: [
				createApplication({
					job: emptyJobTarget({ companyName: 'Analytical Engines' }),
					outputs: ['letter']
				})
			],
			connectionPublic: connection
		});
		expect(seeded.ok).toBe(true);

		const cleared = await upsertSyncedState({
			deviceId,
			applications: null,
			connectionPublic: null
		});
		expect(cleared).toEqual({ ok: true });

		const loaded = await mustLoad(deviceId);
		expect(loaded.profile?.identity.fullName).toBe('Ada Lovelace');
		expect(loaded.applications).toBeNull();
		expect(loaded.connectionPublic).toBeNull();
	});

	it('merges prefs key by key and clears the blob when prefs is null', async () => {
		const deviceId = nextDeviceId();
		const customBlank = template('blank', 'blank');
		const uploaded = template('upload', 'uploaded');
		const seeded = await upsertSyncedState({
			deviceId,
			profile: emptyProfile({ identity: { fullName: 'Ada Lovelace' } }),
			prefs: {
				preferredCvTemplateId: 'europass-inspired',
				preferredLetterTemplateId: 'classic-us',
				customBlank
			}
		});
		expect(seeded.ok).toBe(true);

		const patched = await upsertSyncedState({
			deviceId,
			prefs: {
				preferredCvTemplateId: 'uk-education',
				uploadedTemplate: uploaded
			}
		});
		expect(patched.ok).toBe(true);

		const merged = await mustLoad(deviceId);
		expect(merged.prefs).toEqual({
			preferredCvTemplateId: 'uk-education',
			preferredLetterTemplateId: 'classic-us',
			customBlank,
			uploadedTemplate: uploaded
		});
		expect(merged.profile?.identity.fullName).toBe('Ada Lovelace');

		const narrowed = await upsertSyncedState({
			deviceId,
			prefs: { preferredLetterTemplateId: null }
		});
		expect(narrowed.ok).toBe(true);
		const afterNullKey = await mustLoad(deviceId);
		expect(afterNullKey.prefs).toEqual({
			preferredCvTemplateId: 'uk-education',
			preferredLetterTemplateId: null,
			customBlank,
			uploadedTemplate: uploaded
		});

		const wiped = await upsertSyncedState({ deviceId, prefs: null });
		expect(wiped.ok).toBe(true);
		const cleared = await mustLoad(deviceId);
		expect(cleared.prefs).toBeNull();
		expect(cleared.profile?.identity.fullName).toBe('Ada Lovelace');
	});

	it('merges the next prefs patch when stored prefs JSON is corrupt', async () => {
		const deviceId = nextDeviceId();
		const seeded = await upsertSyncedState({
			deviceId,
			prefs: { preferredCvTemplateId: 'europass-inspired' }
		});
		expect(seeded.ok).toBe(true);

		const db = getDb();
		expect(db).not.toBeNull();
		if (!db) throw new Error('database unavailable');
		await db
			.update(syncedState)
			.set({ prefsJson: '{not-json' })
			.where(eq(syncedState.id, deviceId));

		const patched = await upsertSyncedState({
			deviceId,
			prefs: { preferredLetterTemplateId: 'classic-us' }
		});
		expect(patched.ok).toBe(true);

		const loaded = await mustLoad(deviceId);
		expect(loaded.prefs).toEqual({ preferredLetterTemplateId: 'classic-us' });
	});

	it('keeps each device on its own row', async () => {
		const ada = nextDeviceId();
		const grace = nextDeviceId();
		const savedAda = await upsertSyncedState({
			deviceId: ada,
			profile: emptyProfile({ identity: { fullName: 'Ada Lovelace' } })
		});
		const savedGrace = await upsertSyncedState({
			deviceId: grace,
			profile: emptyProfile({ identity: { fullName: 'Grace Hopper' } })
		});
		expect(savedAda.ok).toBe(true);
		expect(savedGrace.ok).toBe(true);

		expect((await mustLoad(ada)).profile?.identity.fullName).toBe('Ada Lovelace');
		expect((await mustLoad(grace)).profile?.identity.fullName).toBe('Grace Hopper');
	});

	it('returns an empty snapshot when the device has no row', async () => {
		const loaded = await mustLoad(nextDeviceId());
		expect(loaded.profile).toBeNull();
		expect(loaded.applications).toBeNull();
		expect(loaded.connectionPublic).toBeNull();
		expect(loaded.prefs).toBeNull();
		expect(loaded.updatedAt).toBeNull();
	});
});

it('stores both language profiles independently without rewriting a legacy profile', async () => {
	const deviceId = nextDeviceId();
	const legacy = emptyProfile({ id: 'unchanged' });
	const en = emptyProfile({ id: 'english' });
	const pt = emptyProfile({ id: 'portuguese' });
	await upsertSyncedState({ deviceId, profile: legacy });
	await Promise.all([
		saveMirroredProfiles(deviceId, { en }),
		saveMirroredProfiles(deviceId, { pt })
	]);
	expect(await loadMirroredProfiles(deviceId)).toMatchObject({
		en: { id: en.id },
		pt: { id: pt.id }
	});
	await saveMirroredProfiles(deviceId, { en: null });
	expect(await loadMirroredProfiles(deviceId)).toMatchObject({ en: null, pt: { id: pt.id } });
	expect((await mustLoad(deviceId)).profile?.id).toBe(legacy.id);
	expect(await loadMirroredProfiles(nextDeviceId())).toEqual({});
});

it('repairs older stored connection metadata before returning it, without copying secret fields', async () => {
	const deviceId = nextDeviceId();
	await upsertSyncedState({ deviceId, connectionPublic: connection });
	const db = getDb()!;
	await db
		.update(syncedState)
		.set({
			connectionPublicJson: JSON.stringify({
				...connection,
				unknownCredential: 'synthetic-legacy-extra'
			})
		})
		.where(eq(syncedState.id, deviceId));
	const loaded = await mustLoad(deviceId);
	expect(loaded.connectionPublic).toEqual({
		kind: 'api',
		provider: 'openai',
		model: 'gpt-4.1-mini',
		status: 'ready',
		secretRef: 'session'
	});
	const [row] = await db.select().from(syncedState).where(eq(syncedState.id, deviceId));
	expect(row?.connectionPublicJson).not.toContain('synthetic-legacy-extra');
	expect(row?.connectionPublicJson).not.toContain('sk-test-secret');
});

it('normalizes old Manual-only metadata without treating it as an API connection', async () => {
	const deviceId = nextDeviceId();
	await upsertSyncedState({
		deviceId,
		connectionPublic: { kind: 'manual', status: 'manual' } as AiConnection
	});
	expect((await mustLoad(deviceId)).connectionPublic).toEqual({
		kind: 'manual',
		status: 'manual',
		provider: 'manual'
	});
});
