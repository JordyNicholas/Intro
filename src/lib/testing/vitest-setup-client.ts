import 'vitest-browser-svelte';
import '../../app.css';
import { beforeEach } from 'vitest';

beforeEach(() => {
	document.documentElement.lang = 'en';
	document.documentElement.dataset.theme = 'light';
	document.documentElement.style.colorScheme = 'light';
	document.body.style.background = 'var(--canvas)';
	document.body.style.color = 'var(--ink)';
	try {
		localStorage.clear();
	} catch {
		/* ignore quota / private mode */
	}
});
