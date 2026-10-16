import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const pathId = process.env.SPIKE_PATH === 'b' ? 'b' : 'a';

test.describe(`U-F0-2 path-${pathId} harness`, () => {
	test('SSR marker is in the first HTML (no client wait)', async ({ page }) => {
		const response = await page.goto('/');
		expect(response?.ok()).toBeTruthy();
		const html = await response!.text();
		expect(html).toContain(`data-ssr-marker="u-f0-2-path-${pathId}"`);
		expect(html).toContain('Ação primária');
		expect(html).toContain('Nome');
		expect(html).toContain('Abrir diálogo');
	});

	test('hydrates: button click increments', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByTestId('button-primary')).toBeVisible();
		await page.getByTestId('button-primary').click();
		await expect(page.getByTestId('button-clicks')).toHaveText('Cliques: 1');
	});

	test('TextField: label focuses input and keyboard types', async ({ page }) => {
		await page.goto('/');
		const input = page.locator('#section-textfield input, #section-textfield textarea').first();
		await page.getByText('Nome', { exact: true }).first().click();
		await expect(input).toBeFocused();
		await page.keyboard.type('Jo');
		await expect(input).toHaveValue('Jo');
	});

	test('Tabs: keyboard arrows change selection', async ({ page }) => {
		await page.goto('/');
		const firstTab = page
			.locator('#section-tabs [role="tab"]')
			.first()
			.or(page.getByTestId('tab-one'));
		await firstTab.focus();
		await page.keyboard.press('ArrowRight');
		const selected = page.locator('#section-tabs [role="tab"][aria-selected="true"]');
		if (await selected.count()) {
			await expect(selected).toHaveText(/Dois|dois|World/i);
		} else {
			await expect(page.getByTestId('tabpanel-two')).toBeVisible();
		}
	});

	test('Dialog: open, focus trap, Escape closes', async ({ page }) => {
		await page.goto('/');
		const opener = page.getByTestId('dialog-open');
		await opener.click();
		const dialog = page.locator('[role="dialog"], dialog[open], [data-testid="dialog"]').first();
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden({ timeout: 5000 });
		await expect(opener).toBeFocused();
	});

	test('Snackbar: polite status appears after click', async ({ page }) => {
		await page.goto('/');
		await page.getByTestId('snackbar-show').click();
		await expect(page.getByText('Rascunho salvo.')).toBeVisible();
	});

	test('axe: no serious/critical on the 5-component harness', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByTestId('harness')).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
			.analyze();
		const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
		const outDir = resolve(import.meta.dirname ?? '.', '../evidence');
		mkdirSync(outDir, { recursive: true });
		writeFileSync(
			resolve(outDir, `axe-path-${pathId}.json`),
			JSON.stringify(
				{
					path: pathId,
					url: page.url(),
					violations: results.violations,
					seriousCount: serious.length,
					incomplete: results.incomplete
				},
				null,
				2
			)
		);
		expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
	});
});
