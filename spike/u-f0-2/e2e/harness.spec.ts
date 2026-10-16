import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const pathId = process.env.SPIKE_PATH === 'b' ? 'b' : 'a';
const evidenceDir = resolve(import.meta.dirname ?? '.', '../evidence');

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

	test('TextField: associated label exists and input accepts typing', async ({ page }) => {
		await page.goto('/');
		const input = page.locator('#section-textfield input, #section-textfield textarea').first();
		await expect(input).toBeVisible();
		const id = await input.getAttribute('id');
		expect(id, 'TextField input must have an id for label association').toBeTruthy();
		await expect(page.locator(`#section-textfield label[for="${id}"]`)).toHaveCount(1);
		await input.click();
		await expect(input).toBeFocused();
		await page.keyboard.type('Jo');
		await expect(input).toHaveValue('Jo');
	});

	test('Tabs: APG role=tab and ArrowRight changes selection', async ({ page }) => {
		await page.goto('/');
		const tabs = page.locator('#section-tabs [role="tab"]');
		await expect(
			tabs.first(),
			'Tabs must expose role="tab" (APG). Radio+label is not enough.'
		).toBeVisible({ timeout: 5_000 });
		await tabs.first().focus();
		await page.keyboard.press('ArrowRight');
		const selected = page.locator('#section-tabs [role="tab"][aria-selected="true"]');
		await expect(selected).toHaveText(/Dois|dois/i);
	});

	test('Dialog: open, Escape closes, focus returns to trigger', async ({ page }) => {
		await page.goto('/');
		const opener = page.getByTestId('dialog-open');
		await opener.click();
		const dialog = page.locator('[role="dialog"], dialog[open], [data-testid="dialog"]').first();
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden({ timeout: 5000 });
		await expect(opener).toBeFocused();
	});

	test('Snackbar: message visible; record role/aria-live', async ({ page }) => {
		await page.goto('/');
		await page.getByTestId('snackbar-show').click();
		await expect(page.getByText('Rascunho salvo.')).toBeVisible();
		const snapshot = await page.evaluate(() => {
			const root =
				document.querySelector('[data-testid="snackbar-region"]') ??
				document.querySelector('[data-testid="snackbar"]') ??
				document.body;
			const nodes = [...root.querySelectorAll('[role], [aria-live], p, [data-testid]')].map(
				(el) => ({
					tag: el.tagName.toLowerCase(),
					role: el.getAttribute('role'),
					ariaLive: el.getAttribute('aria-live'),
					testid: el.getAttribute('data-testid'),
					text: (el.textContent ?? '').trim().slice(0, 80)
				})
			);
			return {
				hasRoleStatusOrAlert: !!root.querySelector('[role="status"], [role="alert"]'),
				hasAriaLive: !!root.querySelector('[aria-live]'),
				nodes
			};
		});
		mkdirSync(evidenceDir, { recursive: true });
		writeFileSync(
			resolve(evidenceDir, `snackbar-aria-path-${pathId}.json`),
			JSON.stringify({ path: pathId, ...snapshot }, null, 2)
		);
		if (pathId === 'a') {
			await expect(page.getByTestId('snackbar')).toHaveAttribute('role', /status|alert/);
			await expect(page.getByTestId('snackbar')).toHaveAttribute('aria-live', /polite|assertive/);
		}
	});

	test('axe: no serious/critical on the 5-component harness (dialog closed)', async ({
		page
	}) => {
		await page.goto('/');
		await expect(page.getByTestId('harness')).toBeVisible();
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
			.analyze();
		const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
		mkdirSync(evidenceDir, { recursive: true });
		writeFileSync(
			resolve(evidenceDir, `axe-path-${pathId}.json`),
			JSON.stringify(
				{
					path: pathId,
					url: page.url(),
					note: 'Dialog closed; Snackbar not showing. Dark/forced-colors not exercised.',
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
