import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { ensureLibsqlFileParentDir } from './file-url';
import * as schema from './schema';

export type IntroDb = LibSQLDatabase<typeof schema>;

let cached: { client: Client; db: IntroDb } | null = null;
let openError: Error | null = null;
let schemaReady: Promise<void> | undefined;

/**
 * Optional durable DB. Enabled when INTRO_DATABASE_URL is set
 * (e.g. file:./data/intro.db or a Turso URL).
 */
export function isDbEnabled(): boolean {
	return Boolean(process.env.INTRO_DATABASE_URL?.trim());
}

/** Last client open failure (cleared on success). Useful for `/api/sync` error messages. */
export function getDbOpenError(): Error | null {
	return openError;
}

export function getDbClient(): Client | null {
	const url = process.env.INTRO_DATABASE_URL?.trim();
	if (!url) return null;
	if (cached) return cached.client;
	if (openError) return null;
	try {
		ensureLibsqlFileParentDir(url);
		const client = createClient({
			url,
			authToken: process.env.INTRO_DATABASE_AUTH_TOKEN
		});
		const db = drizzle(client, { schema });
		cached = { client, db };
		openError = null;
		return client;
	} catch (error) {
		openError = error instanceof Error ? error : new Error(String(error));
		return null;
	}
}

export function getDb(): IntroDb | null {
	if (!getDbClient()) return null;
	return cached!.db;
}

export async function ensureSchema(): Promise<void> {
	const client = getDbClient();
	if (!client) return;
	schemaReady ??= initializeSchema(client).catch((error) => {
		schemaReady = undefined;
		throw error;
	});
	await schemaReady;
}

async function initializeSchema(client: Client): Promise<void> {
	await client.execute(`
		CREATE TABLE IF NOT EXISTS synced_state (
			id TEXT PRIMARY KEY NOT NULL,
			profile_json TEXT,
			applications_json TEXT,
			connection_public_json TEXT,
			prefs_json TEXT,
			updated_at TEXT NOT NULL
		)
	`);
	await client.execute(`
		CREATE TABLE IF NOT EXISTS synced_profile_slots (
			device_id TEXT NOT NULL,
			lang TEXT NOT NULL CHECK (lang IN ('en', 'pt')),
			profile_json TEXT,
			PRIMARY KEY (device_id, lang)
		)
	`);

	// Older local DBs created before prefs_json — best-effort migrate.
	try {
		await client.execute(`ALTER TABLE synced_state ADD COLUMN prefs_json TEXT`);
	} catch {
		/* column already exists */
	}
}
