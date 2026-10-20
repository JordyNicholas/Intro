import {
	HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	HARNESS_VISUAL_MAX_DIFF_PIXELS,
	HARNESS_VISUAL_THRESHOLD
} from './src/lib/harness/visual';

/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
	testDir: 'e2e',
	timeout: 60_000,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: [['dot'], ['html', { open: 'never' }]],
	snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}-{platform}{ext}',
	expect: {
		toHaveScreenshot: {
			animations: 'disabled',
			caret: 'hide',
			maxDiffPixels: HARNESS_VISUAL_MAX_DIFF_PIXELS,
			maxDiffPixelRatio: HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
			threshold: HARNESS_VISUAL_THRESHOLD,
			scale: 'css'
		}
	},
	use: {
		baseURL: 'http://127.0.0.1:4317',
		trace: 'on-first-retry',
		// SvelteKit SSR paints before hydration; default 'load' races onclick handlers.
		navigationTimeout: 30_000
	},
	webServer: [
		{
			command: 'bun run dev',
			url: 'http://127.0.0.1:4317',
			reuseExistingServer: !process.env.CI,
			timeout: 120_000
		},
		{
			command: 'bun run build && bunx vite preview --host 127.0.0.1 --port 4318',
			url: 'http://127.0.0.1:4318',
			reuseExistingServer: !process.env.CI,
			timeout: 180_000
		}
	]
};

export default config;
