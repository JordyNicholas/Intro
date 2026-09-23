/** @type {import('@playwright/test').PlaywrightTestConfig} */
const config = {
	testDir: 'e2e',
	timeout: 60_000,
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	use: {
		baseURL: 'http://127.0.0.1:4317',
		trace: 'on-first-retry'
	},
	webServer: {
		command: 'bun run dev',
		url: 'http://127.0.0.1:4317',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	}
};

export default config;
