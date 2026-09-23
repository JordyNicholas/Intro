import { expect, test } from '@playwright/test';

test.describe('Intro smoke', () => {
	test('landing shows brand and AI CTA', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { name: /Intro/i }).first()).toBeVisible();
		await expect(
			page.getByRole('link', { name: /Configure AI|Open studio/i }).first()
		).toBeVisible();
	});

	test('manual AI setup reaches studio', async ({ page }) => {
		// Wait for client hydration — SSR paints the wizard before onclick handlers attach.
		await page.goto('/setup/ai', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Connect your AI/i })).toBeVisible();

		await page.getByRole('button', { name: /Manual only/i }).click();
		await expect(page.getByText(/AI setup · 6 \/ 6/i)).toBeVisible();
		await page.getByRole('button', { name: 'Enter studio' }).click();
		await expect(page).toHaveURL(/\/app/, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: /Your applications/i })).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Studio' })).toBeVisible();
	});

	test('theme toggle cycles and persists dark mode', async ({ page }) => {
		await page.goto('/', { waitUntil: 'networkidle' });
		const toggle = page.getByRole('button', { name: /Theme:/i });
		await expect(toggle).toBeVisible();

		// Cycle until Dark (System → Light → Dark)
		for (let i = 0; i < 3; i++) {
			const theme = await page.locator('html').getAttribute('data-theme');
			if (theme === 'dark' && (await toggle.getAttribute('aria-label'))?.includes('Theme: Dark')) {
				break;
			}
			await toggle.click();
			await page.waitForTimeout(50);
		}
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect
			.poll(async () => page.evaluate(() => localStorage.getItem('intro-theme-v1')))
			.toBe('dark');

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	});
});
