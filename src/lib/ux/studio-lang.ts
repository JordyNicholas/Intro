import { browser } from '$app/environment';
import type { ApplicationLang } from '$lib/domain/application';

export const STUDIO_LANG_STORAGE_KEY = 'intro-studio-lang-v1';

export function isStudioLang(value: unknown): value is ApplicationLang {
	return value === 'en' || value === 'pt';
}

/** Studio default for profile assist and new-application language suggestions. */
export function loadStudioLang(): ApplicationLang {
	if (!browser) return 'en';
	try {
		const raw = localStorage.getItem(STUDIO_LANG_STORAGE_KEY);
		return isStudioLang(raw) ? raw : 'en';
	} catch {
		return 'en';
	}
}

export function saveStudioLang(lang: ApplicationLang): void {
	if (!browser) return;
	try {
		localStorage.setItem(STUDIO_LANG_STORAGE_KEY, lang);
	} catch {
		/* ignore quota / private mode */
	}
}
