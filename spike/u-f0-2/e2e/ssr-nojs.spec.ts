import { test, expect } from '@playwright/test';

const pathId = process.env.SPIKE_PATH === 'b' ? 'b' : 'a';

test.use({ javaScriptEnabled: false });

test(`SSR without JS still paints the harness (path-${pathId})`, async ({ page }) => {
	const response = await page.goto('/');
	expect(response?.ok()).toBeTruthy();
	await expect(page.getByTestId('harness')).toBeVisible();
	await expect(page.getByText('Ação primária')).toBeVisible();
	await expect(page.getByText('Nome')).toBeVisible();
	await expect(page.locator('#section-dialog')).toBeVisible();
	await expect(page.locator('#section-tabs')).toBeVisible();
	await expect(page.locator('#section-snackbar')).toBeVisible();
});
