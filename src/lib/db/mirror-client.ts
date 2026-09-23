import { browser } from '$app/environment';
import { STORAGE_KEY, type AiConnection } from '$lib/domain/ai-connection';
import { APPLICATIONS_STORAGE_KEY } from '$lib/domain/application';
import { PROFILE_STORAGE_KEY } from '$lib/domain/profile';
import { publicConnection } from '$lib/ai/secret-vault';

const DEVICE_KEY = 'intro-device-id-v1';

export function getOrCreateDeviceId(): string | null {
	if (!browser) return null;
	try {
		const existing = localStorage.getItem(DEVICE_KEY);
		if (existing) return existing;
		const id =
			typeof crypto !== 'undefined' && 'randomUUID' in crypto
				? crypto.randomUUID()
				: `dev-${Date.now()}`;
		localStorage.setItem(DEVICE_KEY, id);
		return id;
	} catch {
		return null;
	}
}

/** Best-effort mirror to server SQLite/Turso when enabled. Never sends apiKey. */
export function mirrorSync(partial: {
	profile?: unknown;
	applications?: unknown;
	connectionPublic?: unknown;
}): void {
	if (!browser) return;
	const deviceId = getOrCreateDeviceId();
	if (!deviceId) return;
	void fetch('/api/sync', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ deviceId, ...partial })
	}).catch(() => {
		/* durable sync is optional */
	});
}

export type HydrateResult = {
	hydrated: boolean;
	fields: Array<'profile' | 'applications' | 'connection'>;
};

type SyncGetResponse = {
	ok?: boolean;
	profile?: unknown;
	applications?: unknown;
	connectionPublic?: AiConnection | null;
};

/**
 * When local buckets are empty and durable sync is on, fill localStorage from GET /api/sync.
 * Per-bucket only — never overwrites present local data. Never writes apiKey.
 */
export async function hydrateFromMirrorIfEmpty(): Promise<HydrateResult> {
	const empty: HydrateResult = { hydrated: false, fields: [] };
	if (!browser) return empty;
	const deviceId = getOrCreateDeviceId();
	if (!deviceId) return empty;

	let data: SyncGetResponse;
	try {
		const res = await fetch(`/api/sync?deviceId=${encodeURIComponent(deviceId)}`);
		if (!res.ok) return empty;
		data = (await res.json()) as SyncGetResponse;
	} catch {
		return empty;
	}
	if (!data?.ok) return empty;

	const fields: HydrateResult['fields'] = [];

	try {
		const profileMissing = !localStorage.getItem(PROFILE_STORAGE_KEY);
		if (profileMissing && data.profile && typeof data.profile === 'object') {
			localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(data.profile));
			fields.push('profile');
		}

		const appsRaw = localStorage.getItem(APPLICATIONS_STORAGE_KEY);
		const appsEmpty =
			!appsRaw ||
			(() => {
				try {
					const parsed = JSON.parse(appsRaw) as unknown;
					return Array.isArray(parsed) && parsed.length === 0;
				} catch {
					return true;
				}
			})();
		if (
			appsEmpty &&
			Array.isArray(data.applications) &&
			data.applications.length > 0
		) {
			localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(data.applications));
			fields.push('applications');
		}

		const connectionMissing = !localStorage.getItem(STORAGE_KEY);
		if (connectionMissing && data.connectionPublic && typeof data.connectionPublic === 'object') {
			const pub = publicConnection({
				...data.connectionPublic,
				apiKey: undefined
			});
			localStorage.setItem(STORAGE_KEY, JSON.stringify(pub));
			fields.push('connection');
		}
	} catch {
		return empty;
	}

	return { hydrated: fields.length > 0, fields };
}
