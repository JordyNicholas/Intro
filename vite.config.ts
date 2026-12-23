import { defineConfig } from 'vitest/config';
import { sveltekit } from '@sveltejs/kit/vite';
import UnoCSS from 'unocss/vite';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
	plugins: [UnoCSS(), sveltekit()],
	optimizeDeps: { include: ['@tiptap/pm/history'] },
	server: {
		host: '127.0.0.1',
		port: 4317,
		strictPort: true
	},
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						headless: true,
						provider: playwright(),
						instances: [{ browser: 'chromium' }],
						// Vitest default is 414×896. At that width TemplatePicker
						// stacks and the "CV template" heading paints onto the next
						// cell (axe color-contrast). Match the visual harness.
						viewport: { width: 1280, height: 800 }
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					setupFiles: ['./src/lib/testing/vitest-setup-client.ts']
				}
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					globals: true,
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'document-perf',
					environment: 'node',
					include: ['src/lib/eval/held-out/**/*.perf.ts']
				}
			},
			{
				extends: './vite.config.ts',
				test: {
					name: 'release-eval',
					environment: 'node',
					include: ['src/lib/eval/held-out/**/*.eval.ts']
				}
			}
		]
	}
});
