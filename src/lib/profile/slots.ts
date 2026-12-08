import type { ApplicationLang } from '$lib/domain/application';
import { PROFILE_STORAGE_KEY, ProfileSchema, type Profile } from '$lib/domain/profile';
import { safeParse } from 'valibot';

export type ProfileSlots = Partial<Record<ApplicationLang, Profile | null>>;
export const PROFILE_LANGUAGES = ['en', 'pt'] as const;
export const PROFILE_HYDRATED_EVENT = 'intro:profiles-hydrated';

export function profileStorageKey(lang: ApplicationLang): string {
	return `${PROFILE_STORAGE_KEY}:${lang}`;
}

export function parseStoredProfile(raw: string | null): Profile | null {
	if (!raw) return null;
	try {
		const parsed = safeParse(ProfileSchema, JSON.parse(raw));
		return parsed.success ? parsed.output : null;
	} catch {
		return null;
	}
}
