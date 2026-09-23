import { expect, test } from '@playwright/test';

test.describe('Intro smoke', () => {
	test('landing shows brand and AI CTA', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { name: /Intro/i }).first()).toBeVisible();
		await expect(page.getByRole('link', { name: /Configure AI|Open studio/i }).first()).toBeVisible();
	});

	test('manual AI setup reaches studio', async ({ page }) => {
		await page.goto('/setup/ai');
		await expect(page.getByRole('heading', { name: /Connect your AI|Already connected/i })).toBeVisible();

		// Fresh session — pick Manual only if the wizard is showing kinds
		const manual = page.getByRole('button', { name: /Manual only/i });
		if (await manual.isVisible().catch(() => false)) {
			await manual.click();
			await page.getByRole('button', { name: /Save|Confirm|Continue/i }).last().click();
		} else {
			// Already connected gate
			const continueBtn = page.getByRole('link', { name: /Continue to studio/i });
			if (await continueBtn.isVisible().catch(() => false)) {
				await continueBtn.click();
			}
		}

		await page.waitForURL(/\/(app|setup\/ai)/);
		if (page.url().includes('/setup/ai')) {
			// Confirm step for manual
			const save = page.getByRole('button', { name: /Save and open studio|Continue/i });
			if (await save.isVisible().catch(() => false)) {
				await save.click();
			}
		}

		await page.goto('/app');
		await expect(page).toHaveURL(/\/app/);
		await expect(page.getByText(/Applications|Studio|Profile/i).first()).toBeVisible();
	});
});
