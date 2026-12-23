import type { Handle } from '@sveltejs/kit';
import { studioSessionSecret } from '$lib/desktop/studio-session.server';

export const handle: Handle = async ({ event, resolve }) => {
	// Restrict packaged native requests to their fixed local origin. The
	// browser-only build and explicit developer Vite server have no session.
	if (studioSessionSecret()) {
		const origin = process.env.ORIGIN;
		const requestOrigin = event.request.headers.get('origin');
		const site = event.request.headers.get('sec-fetch-site');
		// The native splash navigates from a different local origin. Allow
		// only the initial top-level, read-only document navigation.
		const splashNavigation =
			event.request.method === 'GET' &&
			event.url.pathname === '/' &&
			requestOrigin === null &&
			event.request.headers.get('sec-fetch-mode') === 'navigate' &&
			event.request.headers.get('sec-fetch-dest') === 'document';
		if (
			!origin ||
			event.request.headers.get('host') !== new URL(origin).host ||
			(requestOrigin !== null && requestOrigin !== origin) ||
			(site !== null && site !== 'same-origin' && site !== 'none' && !splashNavigation)
		) {
			return new Response(null, { status: 403, headers: { 'cache-control': 'no-store' } });
		}
	}
	return resolve(event);
};
