import { defineConfig, devices } from '@playwright/test';

const path = process.env.SPIKE_PATH === 'b' ? 'b' : 'a';
const port = path === 'b' ? 4372 : 4371;
const cwd = path === 'b' ? './path-b' : './path-a';
const mode = process.env.SPIKE_MODE === 'dev' ? 'dev' : 'preview';

export default defineConfig({
	testDir: './e2e',
	timeout: 60_000,
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: 0,
	use: {
		baseURL: `http://127.0.0.1:${port}`,
		trace: 'on-first-retry',
		navigationTimeout: 30_000
	},
	projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }],
	webServer: {
		command:
			mode === 'preview'
				? '/home/ubuntu/.bun/bin/bun run preview -- --host 127.0.0.1'
				: '/home/ubuntu/.bun/bin/bun run dev',
		cwd,
		url: `http://127.0.0.1:${port}`,
		reuseExistingServer: false,
		timeout: 180_000
	}
});
