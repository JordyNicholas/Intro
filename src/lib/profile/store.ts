import { browser } from '$app/environment';
import { PROFILE_STORAGE_KEY, type Profile } from '$lib/domain/profile';
import * as v from 'valibot';
import { ProfileSchema } from '$lib/domain/profile';
import { mirrorSync } from '$lib/db/mirror-client';

export function loadProfile(): Profile | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
		if (!raw) return null;
		return v.parse(ProfileSchema, JSON.parse(raw));
	} catch {
		return null;
	}
}

export function saveProfile(profile: Profile): void {
	if (!browser) return;
	const next = { ...profile, updatedAt: new Date().toISOString() };
	localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
	mirrorSync({ profile: next });
}

export function clearProfile(): void {
	if (!browser) return;
	localStorage.removeItem(PROFILE_STORAGE_KEY);
	mirrorSync({ profile: null });
}

export function profileSummaryLabel(profile: Profile | null): string {
	if (!profile) return 'No profile yet';
	const name = profile.identity.fullName?.trim();
	if (name) return name;
	return 'Profile draft (unnamed)';
}
