import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** Durable public blobs — never store API keys here. */
export const syncedState = sqliteTable('synced_state', {
	id: text('id').primaryKey(), // device id
	profileJson: text('profile_json'),
	applicationsJson: text('applications_json'),
	connectionPublicJson: text('connection_public_json'),
	updatedAt: text('updated_at').notNull()
});

export type SyncedStateRow = typeof syncedState.$inferSelect;
