import { browser } from '$app/environment';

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
