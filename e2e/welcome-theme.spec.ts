import { expect, test } from '@playwright/test';
import { axePublicState } from '../src/lib/testing/axe-routes';

for (const theme of ['light', 'dark'] as const) {
	test(`welcome keeps the sample on ivory in ${theme}`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await page.addInitScript((data) => {
			for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
		}, axePublicState(theme));
		await page.goto('/', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1 })).toHaveCSS(
			'font-family',
			/Intro Baskerville/
		);
		await expect(page.locator('.welcome-sheet')).toHaveCSS(
			'background-color',
			'rgb(248, 245, 237)'
		);
		await expect(page.getByText('Sample CV · Fictional profile')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Manual comparison' }).first()).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	});
}
