import { browser } from '$app/environment';
import type { ApplicationLang } from '$lib/domain/application';

export const STUDIO_LANG_STORAGE_KEY = 'intro-studio-lang-v1';

/** Layout owns the value. Pages read it so the studio switches language together. */
export const STUDIO_LANG_CONTEXT = Symbol('intro-studio-lang');

export type StudioLangContext = {
	get current(): ApplicationLang;
	set current(value: ApplicationLang);
};

export function isStudioLang(value: unknown): value is ApplicationLang {
	return value === 'en' || value === 'pt';
}

/** Studio language for the interface, profile assist, and new-application suggestions. */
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
