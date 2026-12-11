import { getDbClient } from './client';
import { parseStoredProfile, type ProfileSlots } from '$lib/profile/slots';

export async function saveMirroredProfiles(deviceId: string, profiles: ProfileSlots) {
	const client = getDbClient();
	if (!client) throw new Error('Profile mirror is unavailable.');
	const entries = Object.entries(profiles);
	if (!entries.length) return;
	await client.batch(
		entries.map(([lang, profile]) => ({
			sql: `INSERT INTO synced_profile_slots (device_id, lang, profile_json)
			VALUES (?, ?, ?)
			ON CONFLICT (device_id, lang) DO UPDATE SET profile_json = excluded.profile_json`,
			args: [deviceId, lang, profile === null ? null : JSON.stringify(profile)]
		})),
		'write'
	);
}

export async function loadMirroredProfiles(deviceId: string): Promise<ProfileSlots> {
	const client = getDbClient();
	if (!client) return {};
	const { rows } = await client.execute({
		sql: 'SELECT lang, profile_json FROM synced_profile_slots WHERE device_id = ?',
		args: [deviceId]
	});
	const profiles: ProfileSlots = {};
	for (const row of rows) {
		if (row.lang !== 'en' && row.lang !== 'pt') continue;
		if (row.profile_json === null) profiles[row.lang] = null;
		else if (typeof row.profile_json === 'string') {
			const profile = parseStoredProfile(row.profile_json);
			if (profile) profiles[row.lang] = profile;
		}
	}
	return profiles;
}
