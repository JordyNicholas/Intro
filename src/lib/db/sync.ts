import { eq } from 'drizzle-orm';
import type { AiConnection } from '$lib/domain/ai-connection';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { ensureSchema, getDb, isDbEnabled } from './client';
import { syncedState } from './schema';

export type SyncPayload = {
	deviceId: string;
	profile?: Profile | null;
	applications?: Application[] | null;
	connectionPublic?: AiConnection | null;
};

function stripSecret(connection: AiConnection | null | undefined): AiConnection | null {
	if (!connection) return null;
	const { apiKey: _k, ...rest } = connection;
	return rest;
}

export async function upsertSyncedState(payload: SyncPayload): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
	const db = getDb();
	if (!db) {
		return { ok: false, code: 'db_disabled', message: 'INTRO_DATABASE_URL is not configured.' };
	}
	await ensureSchema();

	const now = new Date().toISOString();
	const existing = await db.select().from(syncedState).where(eq(syncedState.id, payload.deviceId)).limit(1);
	const prev = existing[0];

	const row = {
		id: payload.deviceId,
		profileJson:
			payload.profile === undefined
				? (prev?.profileJson ?? null)
				: payload.profile
					? JSON.stringify(payload.profile)
					: null,
		applicationsJson:
			payload.applications === undefined
				? (prev?.applicationsJson ?? null)
				: payload.applications
					? JSON.stringify(payload.applications)
					: null,
		connectionPublicJson:
			payload.connectionPublic === undefined
				? (prev?.connectionPublicJson ?? null)
				: payload.connectionPublic
					? JSON.stringify(stripSecret(payload.connectionPublic))
					: null,
		updatedAt: now
	};

	if (prev) {
		await db.update(syncedState).set(row).where(eq(syncedState.id, payload.deviceId));
	} else {
		await db.insert(syncedState).values(row);
	}
	return { ok: true };
}

export async function loadSyncedState(deviceId: string): Promise<{
	ok: true;
	profile: Profile | null;
	applications: Application[] | null;
	connectionPublic: AiConnection | null;
	updatedAt: string | null;
} | { ok: false; code: string; message: string }> {
	const db = getDb();
	if (!db) {
		return { ok: false, code: 'db_disabled', message: 'INTRO_DATABASE_URL is not configured.' };
	}
	await ensureSchema();
	const rows = await db.select().from(syncedState).where(eq(syncedState.id, deviceId)).limit(1);
	const row = rows[0];
	if (!row) {
		return {
			ok: true,
			profile: null,
			applications: null,
			connectionPublic: null,
			updatedAt: null
		};
	}
	return {
		ok: true,
		profile: row.profileJson ? (JSON.parse(row.profileJson) as Profile) : null,
		applications: row.applicationsJson
			? (JSON.parse(row.applicationsJson) as Application[])
			: null,
		connectionPublic: row.connectionPublicJson
			? (JSON.parse(row.connectionPublicJson) as AiConnection)
			: null,
		updatedAt: row.updatedAt
	};
}

export { isDbEnabled, stripSecret };
