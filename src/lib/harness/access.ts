import { error } from '@sveltejs/kit';

/** `/dev/harness` is a Vite-dev surface. Production and Tauri release must 404. */
export function isHarnessEnabled(isDev: boolean): boolean {
	return isDev;
}

export function assertHarnessAvailable(isDev: boolean): void {
	if (!isHarnessEnabled(isDev)) {
		error(404, 'Not found');
	}
}
