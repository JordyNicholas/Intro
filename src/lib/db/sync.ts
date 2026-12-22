import { and, eq } from 'drizzle-orm';
import type { AiConnection } from '$lib/domain/ai-connection';
import { compatibleConnectionMetadata, publicConnection } from '$lib/ai/secret-vault';
import type { Application } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import { ensureSchema, getDb, getDbOpenError, isDbEnabled } from './client';
import { syncedState } from './schema';
import type { SyncPrefs } from './sync-prefs';

function dbUnavailable(): { ok: false; code: string; message: string } {
	const openErr = getDbOpenError();
	if (openErr) {
		return {
			ok: false,
			code: 'db_open_failed',
			message: openErr.message
		};
	}
	return { ok: false, code: 'db_disabled', message: 'INTRO_DATABASE_URL is not configured.' };
}

export type { SyncPrefs } from './sync-prefs';

export type SyncPayload = {
	deviceId: string;
	profile?: Profile | null;
	applications?: Application[] | null;
	connectionPublic?: AiConnection | null;
	prefs?: SyncPrefs | null;
};

function stripSecret(connection: AiConnection | null | undefined): AiConnection | null {
	const compatible = compatibleConnectionMetadata(connection);
	return compatible ? publicConnection(compatible) : null;
}

function sanitizedConnectionJson(raw: string | null | undefined): string | null {
	if (!raw) return null;
	try {
		const sanitized = stripSecret(JSON.parse(raw));
		return sanitized ? JSON.stringify(sanitized) : null;
	} catch {
		return null;
	}
}

function mergePrefs(
	prevRaw: string | null | undefined,
	next: SyncPrefs | null | undefined
): string | null {
	if (next === undefined) return prevRaw ?? null;
	if (next === null) return null;
	let prev: SyncPrefs = {};
	if (prevRaw) {
		try {
			prev = JSON.parse(prevRaw) as SyncPrefs;
		} catch {
			prev = {};
		}
	}
	const merged: SyncPrefs = { ...prev };
	if ('preferredCvTemplateId' in next) merged.preferredCvTemplateId = next.preferredCvTemplateId;
	if ('preferredLetterTemplateId' in next)
		merged.preferredLetterTemplateId = next.preferredLetterTemplateId;
	if ('customBlank' in next) merged.customBlank = next.customBlank;
	if ('uploadedTemplate' in next) merged.uploadedTemplate = next.uploadedTemplate;
	return JSON.stringify(merged);
}

export async function upsertSyncedState(
	payload: SyncPayload
): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
	const db = getDb();
	if (!db) return dbUnavailable();
	await ensureSchema();

	const now = new Date().toISOString();
	const existing = await db
		.select()
		.from(syncedState)
		.where(eq(syncedState.id, payload.deviceId))
		.limit(1);
	const prev = existing[0];

	const nextConnection = stripSecret(payload.connectionPublic);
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
				? sanitizedConnectionJson(prev?.connectionPublicJson)
				: nextConnection
					? JSON.stringify(nextConnection)
					: null,
		prefsJson:
			payload.prefs === undefined
				? (prev?.prefsJson ?? null)
				: mergePrefs(prev?.prefsJson, payload.prefs),
		updatedAt: now
	};

	if (prev) {
		await db.update(syncedState).set(row).where(eq(syncedState.id, payload.deviceId));
	} else {
		await db.insert(syncedState).values(row);
	}
	return { ok: true };
}

export async function loadSyncedState(deviceId: string): Promise<
	| {
			ok: true;
			profile: Profile | null;
			applications: Application[] | null;
			connectionPublic: AiConnection | null;
			prefs: SyncPrefs | null;
			updatedAt: string | null;
	  }
	| { ok: false; code: string; message: string }
> {
	const db = getDb();
	if (!db) return dbUnavailable();
	await ensureSchema();
	const rows = await db.select().from(syncedState).where(eq(syncedState.id, deviceId)).limit(1);
	const row = rows[0];
	if (!row) {
		return {
			ok: true,
			profile: null,
			applications: null,
			connectionPublic: null,
			prefs: null,
			updatedAt: null
		};
	}
	const sanitized = sanitizedConnectionJson(row.connectionPublicJson);
	if (row.connectionPublicJson !== sanitized && row.connectionPublicJson !== null) {
		// Repair older metadata only if the original row has not changed.
		// A read-only mirror can still return the sanitized projection.
		try {
			await db
				.update(syncedState)
				.set({ connectionPublicJson: sanitized })
				.where(
					and(
						eq(syncedState.id, deviceId),
						eq(syncedState.connectionPublicJson, row.connectionPublicJson)
					)
				);
		} catch {
			/* Do not log or return the original connection metadata. */
		}
	}
	return {
		ok: true,
		profile: row.profileJson ? (JSON.parse(row.profileJson) as Profile) : null,
		applications: row.applicationsJson ? (JSON.parse(row.applicationsJson) as Application[]) : null,
		connectionPublic: sanitized ? (JSON.parse(sanitized) as AiConnection) : null,
		prefs: row.prefsJson ? (JSON.parse(row.prefsJson) as SyncPrefs) : null,
		updatedAt: row.updatedAt
	};
}

export { isDbEnabled, stripSecret };
