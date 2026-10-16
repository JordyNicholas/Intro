import { sveltekit } from '@sveltejs/kit/vite';
import UnoCSS from 'unocss/vite';
import { defineConfig } from 'vite';
import { functionsMixins } from 'vite-plugin-functions-mixins';

export default defineConfig({
	plugins: [UnoCSS(), functionsMixins({ deps: ['m3-svelte'] }), sveltekit()],
	server: { host: '127.0.0.1', port: 4372 },
	preview: { host: '127.0.0.1', port: 4372 }
});
