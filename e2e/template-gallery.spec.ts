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

test('both galleries align the default action and link to publisher-hosted PDFs', async ({
	page
}) => {
	await page.addInitScript((data) => {
		for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
	}, axeManualStudioState('light'));
	await page.goto('/app/templates', { waitUntil: 'networkidle' });
	for (const [kind, template] of [
		['CV templates', 'Stanford Career'],
		['Cover letter templates', 'Stanford Career']
	]) {
		await page.getByRole('button', { name: kind, exact: true }).click();
		const card = page
			.getByRole('heading', { name: template, exact: true })
			.locator('xpath=ancestor::li[1]');
		const footer = card.locator('footer');
		await expect(footer.getByRole('link', { name: 'Official source' })).toBeVisible();
		await expect(footer.getByRole('link', { name: 'Reference PDF' })).toHaveAttribute(
			'href',
			/^https:\/\/careered\.stanford\.edu\/.*\.pdf$/
		);
		await expect(
			footer.getByRole('button', { name: 'Use as default: Stanford Career' })
		).toBeVisible();
	}
	await page.getByRole('button', { name: 'Preview sample letter: Stanford Career' }).click();
	await expect(page.getByRole('dialog')).toContainText('Introducing structured code reviews');
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Preview sample letter: Stanford Email' }).click();
	await expect(page.getByRole('dialog')).toContainText('I have attached my CV');
	await expect(page.getByRole('dialog')).not.toContainText('Introducing structured code reviews');
});
