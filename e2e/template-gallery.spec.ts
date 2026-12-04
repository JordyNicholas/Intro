import { expect, test } from '@playwright/test';
import { axeManualStudioState } from '../src/lib/testing/axe-routes';

test('letter models preview with ivory paper and save a separate default', async ({ page }) => {
	await page.addInitScript((data) => {
		for (const [key, value] of Object.entries(data)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, axeManualStudioState('dark'));
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/app/templates', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'CV models', level: 1 })).toBeVisible();
	await page.getByRole('button', { name: 'Cover letter templates', exact: true }).click();
	const button = page.getByRole('button', { name: 'Preview sample letter: Harvard MCS' });
	await button.press('Enter');
	const dialog = page.getByRole('dialog', { name: 'Harvard MCS' });
	await expect(dialog).toContainText('John Doe');
	await expect(dialog.locator('.letter-sample-paper')).toHaveCSS(
		'background-color',
		'rgb(248, 245, 237)'
	);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(button).toBeFocused();
	const stanford = page.getByRole('button', { name: 'Use as default: Stanford Email' });
	await stanford.click();
	await expect(page.getByRole('button', { name: 'Default: Stanford Email' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.reload();
	await page.getByRole('button', { name: 'Cover letter templates', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Default: Stanford Email' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: 'CV templates', exact: true }).click();
	await expect(
		page.getByRole('button', { name: 'Preview sample CV for Harvard College' })
	).toBeVisible();
});
