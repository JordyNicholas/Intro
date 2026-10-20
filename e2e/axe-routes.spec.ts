import { expect, test, type Page } from '@playwright/test';
import {
	formatAxeViolations,
	formatOrphanSelectors,
	partitionAxeViolations
} from '../src/lib/testing/axe';
import {
	AXE_PAGE_ROUTES,
	AXE_ROUTE_EXCEPTIONS,
	AXE_THEMES,
	AXE_WIZARD_NARROW_VIEWPORT,
	axeManualStudioState,
	axePublicState,
	type AxePageRoute,
	type AxeTheme
} from '../src/lib/testing/axe-routes';
import { runAxeOnPage } from './run-axe';

async function seedRoute(page: Page, route: AxePageRoute, theme: AxeTheme) {
	const state =
		route.setup === 'manual-studio' ? axeManualStudioState(theme) : axePublicState(theme);
	await page.addInitScript((entries: Record<string, string>) => {
		for (const [key, value] of Object.entries(entries)) {
			localStorage.setItem(key, value);
		}
	}, state);
}

test.describe('axe routes (Q-F0-4)', () => {
	for (const route of AXE_PAGE_ROUTES) {
		for (const theme of route.themes) {
			test(`${route.id} · ${theme}`, async ({ page }) => {
				await seedRoute(page, route, theme);
				await page.goto(route.path, { waitUntil: 'networkidle' });
				await expect(page.getByRole('heading', { name: route.readyHeading }).first()).toBeVisible();
				await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

				const results = await runAxeOnPage(page);
				const { failing, allowed, orphanSelectors } = partitionAxeViolations(
					results.violations,
					AXE_ROUTE_EXCEPTIONS,
					{ routeId: route.id, theme }
				);

				if (allowed.length > 0) {
					console.log(`axe exceptions on ${route.id} (${theme}):\n${formatAxeViolations(allowed)}`);
				}
				expect(
					formatOrphanSelectors(orphanSelectors),
					`orphan axe selectors on ${route.id} (${theme})`
				).toBe('');
				expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
				expect(failing).toEqual([]);
			});
		}
	}
});

test.describe('axe wizard 414px', () => {
	const wizard = AXE_PAGE_ROUTES.find((route) => route.id === 'application-new');
	if (!wizard) {
		throw new Error('application-new is missing from AXE_PAGE_ROUTES');
	}

	for (const theme of AXE_THEMES) {
		test(`${wizard.id} · ${theme} · 414`, async ({ page }) => {
			await page.setViewportSize(AXE_WIZARD_NARROW_VIEWPORT);
			await seedRoute(page, wizard, theme);
			await page.goto(wizard.path, { waitUntil: 'networkidle' });
			await expect(page.getByRole('heading', { name: wizard.readyHeading }).first()).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

			const results = await runAxeOnPage(page);
			const { failing, allowed, orphanSelectors } = partitionAxeViolations(
				results.violations,
				AXE_ROUTE_EXCEPTIONS,
				{ routeId: wizard.id, theme }
			);

			if (allowed.length > 0) {
				console.log(`axe exceptions on ${wizard.id} (${theme}):\n${formatAxeViolations(allowed)}`);
			}
			expect(
				formatOrphanSelectors(orphanSelectors),
				`orphan axe selectors on ${wizard.id} (${theme})`
			).toBe('');
			expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
			expect(failing).toEqual([]);
		});
	}
});
