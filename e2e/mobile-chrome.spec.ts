import { expect, test } from '@playwright/test';

test.describe('Studio chrome (mobile)', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test('nav links have usable touch targets', async ({ page }) => {
		await page.goto('/setup/ai', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /Manual only/i }).click();
		await page.getByRole('button', { name: 'Enter studio' }).click();
		await expect(page).toHaveURL(/\/app/);

		await page.getByRole('button', { name: 'Browse' }).click();
		const nav = page.getByRole('navigation', { name: 'Studio' });
		await expect(nav).toBeVisible();
		const links = nav.getByRole('link');
		const count = await links.count();
		expect(count).toBeGreaterThanOrEqual(3);

		for (let i = 0; i < count; i++) {
			const box = await links.nth(i).boundingBox();
			expect(box).toBeTruthy();
			expect(box!.height).toBeGreaterThanOrEqual(40);
		}

		await page.keyboard.press('Escape');
		await expect(page.getByRole('button', { name: 'Browse' })).toBeFocused();
		await expect(page.getByRole('link', { name: /^AI$/i })).toBeVisible();
	});
});
