import { browser } from '$app/environment';
import { STORAGE_KEY, type AiConnection } from '$lib/domain/ai-connection';
import { APPLICATIONS_STORAGE_KEY } from '$lib/domain/application';
import {
	parseStoredProfile,
	PROFILE_HYDRATED_EVENT,
	PROFILE_LANGUAGES,
	profileStorageKey,
	type ProfileSlots
} from '$lib/profile/slots';
import { PROFILE_STORAGE_KEY } from '$lib/domain/profile';
import {
	CUSTOM_TEMPLATE_STORAGE_KEY,
	PREFERRED_TEMPLATE_STORAGE_KEY,
	UPLOADED_TEMPLATE_STORAGE_KEY
} from '$lib/domain/template';
import { PREFERRED_LETTER_TEMPLATE_STORAGE_KEY } from '$lib/domain/letter-template';
import {
	compatibleConnectionMetadata,
	publicConnection,
	resolveCredentialVault
} from '$lib/ai/secret-vault';
import type { SyncPrefs } from './sync-prefs';

const DEVICE_KEY = 'intro-device-id-v1';

export function getOrCreateDeviceId(): string | null {
	if (!browser) return null;
	try {
		const existing = localStorage.getItem(DEVICE_KEY);
		if (existing && /^[a-zA-Z0-9_-]{1,128}$/.test(existing)) return existing;
		const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : null;
		if (!id) return null;
		localStorage.setItem(DEVICE_KEY, id);
		return id;
	} catch {
		return null;
	}
}

/** Best-effort mirror to server SQLite/Turso when enabled. Never sends apiKey. */
export function mirrorSync(partial: {
	profile?: unknown;
	profiles?: ProfileSlots;
	applications?: unknown;
	connectionPublic?: AiConnection | null;
	prefs?: SyncPrefs | null;
}): void {
	if (!browser) return;
	const deviceId = getOrCreateDeviceId();
	if (!deviceId) return;
	const compatible = compatibleConnectionMetadata(partial.connectionPublic);
	void fetch('/api/sync', {
		method: 'PUT',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			deviceId,
			...partial,
			...(partial.connectionPublic !== undefined
				? {
						connectionPublic: compatible ? publicConnection(compatible) : null
					}
				: {})
		})
	})
		.then(async (response) => {
			// Consume the small acknowledgement so Chromium can release its request.
			await response.text();
		})
		.catch(() => {
			/* durable sync is optional */
		});
}

export type HydrateField = 'profile' | 'applications' | 'connection' | 'prefs';

export type HydrateResult = {
	hydrated: boolean;
	fields: HydrateField[];
};

type SyncGetResponse = {
	ok?: boolean;
	profile?: unknown;
	profiles?: ProfileSlots;
	applications?: unknown;
	connectionPublic?: AiConnection | null;
	prefs?: SyncPrefs | null;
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
		if (!res.ok) {
			await res.text();
			return empty;
		}
		data = (await res.json()) as SyncGetResponse;
	} catch {
		return empty;
	}
	if (!data?.ok) return empty;

	const fields: HydrateField[] = [];

	try {
		const profileMissing = !localStorage.getItem(PROFILE_STORAGE_KEY);
		if (profileMissing && data.profile && typeof data.profile === 'object') {
			localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(data.profile));
			fields.push('profile');
		}

		for (const lang of PROFILE_LANGUAGES) {
			const key = profileStorageKey(lang);
			const fromMirror = data.profiles?.[lang];
			if (localStorage.getItem(key) === null && fromMirror !== undefined) {
				const raw = JSON.stringify(fromMirror);
				if (fromMirror === null || parseStoredProfile(raw)) {
					localStorage.setItem(key, raw);
					if (!fields.includes('profile')) fields.push('profile');
				}
			}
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
		if (appsEmpty && Array.isArray(data.applications) && data.applications.length > 0) {
			localStorage.setItem(APPLICATIONS_STORAGE_KEY, JSON.stringify(data.applications));
			fields.push('applications');
		}

		const connectionMissing = !localStorage.getItem(STORAGE_KEY);
		const compatible = compatibleConnectionMetadata(data.connectionPublic);
		if (connectionMissing && compatible) {
			const pub = publicConnection(compatible);
			resolveCredentialVault().discardForMirror();
			localStorage.setItem(STORAGE_KEY, JSON.stringify(pub));
			fields.push('connection');
		}

		const prefs = data.prefs;
		if (prefs && typeof prefs === 'object') {
			let prefsTouched = false;
			if (!localStorage.getItem(PREFERRED_TEMPLATE_STORAGE_KEY) && prefs.preferredCvTemplateId) {
				localStorage.setItem(PREFERRED_TEMPLATE_STORAGE_KEY, prefs.preferredCvTemplateId);
				prefsTouched = true;
			}
			if (
				!localStorage.getItem(PREFERRED_LETTER_TEMPLATE_STORAGE_KEY) &&
				prefs.preferredLetterTemplateId
			) {
				localStorage.setItem(
					PREFERRED_LETTER_TEMPLATE_STORAGE_KEY,
					prefs.preferredLetterTemplateId
				);
				prefsTouched = true;
			}
			if (!localStorage.getItem(CUSTOM_TEMPLATE_STORAGE_KEY) && prefs.customBlank) {
				localStorage.setItem(CUSTOM_TEMPLATE_STORAGE_KEY, JSON.stringify(prefs.customBlank));
				prefsTouched = true;
			}
			if (!localStorage.getItem(UPLOADED_TEMPLATE_STORAGE_KEY) && prefs.uploadedTemplate) {
				localStorage.setItem(UPLOADED_TEMPLATE_STORAGE_KEY, JSON.stringify(prefs.uploadedTemplate));
				prefsTouched = true;
			}
			if (prefsTouched) fields.push('prefs');
		}
	} catch {
		return empty;
	}

	if (fields.includes('profile') && typeof window !== 'undefined')
		window.dispatchEvent(new Event(PROFILE_HYDRATED_EVENT));
	return { hydrated: fields.length > 0, fields };
}
