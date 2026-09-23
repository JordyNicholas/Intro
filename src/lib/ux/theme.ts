import { browser } from '$app/environment';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'intro-theme-v1';

const PREFERENCES: ThemePreference[] = ['system', 'light', 'dark'];

export function isThemePreference(value: unknown): value is ThemePreference {
	return value === 'system' || value === 'light' || value === 'dark';
}

export function loadThemePreference(): ThemePreference {
	if (!browser) return 'system';
	try {
		const raw = localStorage.getItem(THEME_STORAGE_KEY);
		return isThemePreference(raw) ? raw : 'system';
	} catch {
		return 'system';
	}
}

export function saveThemePreference(preference: ThemePreference): void {
	if (!browser) return;
	try {
		localStorage.setItem(THEME_STORAGE_KEY, preference);
	} catch {
		/* ignore quota / private mode */
	}
}

export function systemPrefersDark(): boolean {
	if (!browser) return false;
	return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(
	preference: ThemePreference,
	systemDark = systemPrefersDark()
): ResolvedTheme {
	if (preference === 'light') return 'light';
	if (preference === 'dark') return 'dark';
	return systemDark ? 'dark' : 'light';
}

export function cycleThemePreference(preference: ThemePreference): ThemePreference {
	const i = PREFERENCES.indexOf(preference);
	return PREFERENCES[(i + 1) % PREFERENCES.length]!;
}

export function applyResolvedTheme(resolved: ResolvedTheme): void {
	if (!browser) return;
	const root = document.documentElement;
	root.dataset.theme = resolved;
	root.style.colorScheme = resolved;
}

export function preferenceLabel(preference: ThemePreference): string {
	if (preference === 'system') return 'System';
	if (preference === 'light') return 'Light';
	return 'Dark';
}
