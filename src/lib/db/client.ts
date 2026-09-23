import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema';

export type IntroDb = LibSQLDatabase<typeof schema>;

let cached: { client: Client; db: IntroDb } | null = null;

/**
 * Optional durable DB. Enabled when INTRO_DATABASE_URL is set
 * (e.g. file:./data/intro.db or a Turso URL).
 */
export function isDbEnabled(): boolean {
	return Boolean(process.env.INTRO_DATABASE_URL?.trim());
}

export function getDbClient(): Client | null {
	const url = process.env.INTRO_DATABASE_URL?.trim();
	if (!url) return null;
	if (cached) return cached.client;
	const client = createClient({
		url,
		authToken: process.env.INTRO_DATABASE_AUTH_TOKEN
	});
	const db = drizzle(client, { schema });
	cached = { client, db };
	return client;
}

export function getDb(): IntroDb | null {
	if (!getDbClient()) return null;
	return cached!.db;
}

export async function ensureSchema(): Promise<void> {
	const client = getDbClient();
	if (!client) return;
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
	// Older local DBs created before prefs_json — best-effort migrate.
	try {
		await client.execute(`ALTER TABLE synced_state ADD COLUMN prefs_json TEXT`);
	} catch {
		/* column already exists */
	}
}
