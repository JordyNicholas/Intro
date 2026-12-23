import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('packaged splash never navigates on rejected startup and only retries explicitly', async ({
	page
}) => {
	const html = readFileSync('src-tauri/desktop-ui/index.html', 'utf8');
	let navigation = 0;
	await page.addInitScript(() => {
		let invocations = 0;
		Object.assign(window, {
			__TAURI_INTERNALS__: {
				invoke: async (command: string) => {
					if (command !== 'ensure_studio') throw new Error('Unexpected invoke');
					if (++invocations === 1)
						throw new Error('Port 4317 is already in use by another service.');
					return 'ready';
				}
			}
		});
	});
	await page.route('http://intro-shell.test/', (route) =>
		route.fulfill({ contentType: 'text/html', body: html })
	);
	await page.route('http://127.0.0.1:4317/', (route) => {
		navigation++;
		return route.fulfill({ contentType: 'text/html', body: '<h1>Owned Studio</h1>' });
	});
	await page.goto('http://intro-shell.test/');
	await expect(page.getByRole('status')).toContainText('Port 4317 is already in use');
	await expect(page.getByRole('button', { name: 'Retry' })).toBeEnabled();
	// The old splash polled TCP/HTTP reachability every two seconds.
	await page.waitForTimeout(2200);
	expect(navigation).toBe(0);
	await page.getByRole('button', { name: 'Retry' }).click();
	await expect(page.getByRole('heading', { name: 'Owned Studio' })).toBeVisible();
	expect(navigation).toBe(1);
});
