import { dev } from '$app/environment';
import { assertHarnessAvailable } from '$lib/harness/access';

export const prerender = false;

export function load() {
	assertHarnessAvailable(dev);
}
