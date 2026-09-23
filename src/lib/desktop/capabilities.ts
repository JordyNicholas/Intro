/**
 * Desktop capability detection for Intro.
 * Tauri injects globals; INTRO_DESKTOP=1 marks server-side desktop builds.
 */

export type DesktopCapabilities = {
	isDesktop: boolean;
	cliAllowed: boolean;
	localSqliteDefault: boolean;
};

export function readDesktopCapabilities(
	globalThisLike: Record<string, unknown> = globalThis as Record<string, unknown>
): DesktopCapabilities {
	const tauri =
		'__TAURI_INTERNALS__' in globalThisLike ||
		'__TAURI__' in globalThisLike ||
		Boolean(globalThisLike.__INTRO_DESKTOP__);
	const envFlag =
		typeof process !== 'undefined' && process.env?.INTRO_DESKTOP === '1';
	const isDesktop = Boolean(tauri || envFlag);
	return {
		isDesktop,
		cliAllowed: isDesktop,
		localSqliteDefault: isDesktop
	};
}

export function isDesktopRuntime(): boolean {
	return readDesktopCapabilities().isDesktop;
}
