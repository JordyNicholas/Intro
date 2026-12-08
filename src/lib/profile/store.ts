import { browser } from '$app/environment';
import { PROFILE_STORAGE_KEY, type Profile } from '$lib/domain/profile';
import type { Application, ApplicationLang } from '$lib/domain/application';
import { mirrorSync } from '$lib/db/mirror-client';
import { loadStudioLang } from '$lib/ux/studio-lang';
import { parseStoredProfile, PROFILE_LANGUAGES, profileStorageKey } from './slots';

export function loadProfile(lang = loadStudioLang()): Profile | null {
	return parseStoredProfile(profileSnapshot(lang));
}

export function profileSnapshot(lang: ApplicationLang): string | null {
	if (!browser) return null;
	try {
		return localStorage.getItem(profileStorageKey(lang));
	} catch {
		return null;
	}
}

/** Preserve pre-language data, but never merge it into an active profile. */
export function loadLegacyProfile(): Profile | null {
	if (!browser) return null;
	try {
		return parseStoredProfile(localStorage.getItem(PROFILE_STORAGE_KEY));
	} catch {
		return null;
	}
}

/** Legacy drafts retain their original evidence; a pin never falls back to another profile. */
export function loadApplicationProfile(app: Application | null): Profile | null {
	if (!app) return null;
	if (app.profileId) {
		for (const lang of PROFILE_LANGUAGES) {
			const profile = loadProfile(lang);
			if (profile?.id === app.profileId) return profile;
		}
		const legacy = loadLegacyProfile();
		return legacy?.id === app.profileId ? legacy : null;
	}
	// Old applications without an explicit pin used the only profile in storage.
	return loadLegacyProfile() ?? loadProfile(app.lang ?? app.cvLang ?? app.letterLang ?? 'en');
}

export function saveProfile(profile: Profile, lang = loadStudioLang()): void {
	if (!browser) return;
	const next = { ...profile, updatedAt: new Date().toISOString() };
	localStorage.setItem(profileStorageKey(lang), JSON.stringify(next));
	mirrorSync({ profiles: { [lang]: next } });
}

export function clearProfile(lang = loadStudioLang()): void {
	if (!browser) return;
	// A tombstone prevents an in-flight hydration from reviving a cleared profile.
	localStorage.setItem(profileStorageKey(lang), 'null');
	mirrorSync({ profiles: { [lang]: null } });
}

export function profileSummaryLabel(profile: Profile | null): string {
	if (!profile) return 'No profile yet';
	const name = profile.identity.fullName?.trim();
	if (name) return name;
	return 'Profile draft (unnamed)';
}
