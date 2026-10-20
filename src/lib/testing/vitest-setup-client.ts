import 'vitest-browser-svelte';
import '@fontsource-variable/roboto-flex';
import '$lib/theme/m3-tokens.generated.css';
import 'virtual:uno.css';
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
