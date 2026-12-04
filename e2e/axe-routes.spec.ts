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
	AXE_JOBSPEC_NARROW_VIEWPORT,
	AXE_WIZARD_NARROW_VIEWPORT,
	axeManualStudioDraftState,
	axeManualStudioState,
	axePublicState,
	type AxePageRoute,
	type AxeTheme
} from '../src/lib/testing/axe-routes';
import { studioCopy } from '../src/lib/ux/studio-copy';
import { runAxeOnPage } from './run-axe';

const DESK_ROUTE = AXE_PAGE_ROUTES.find((route) => route.id === 'application-desk');
if (!DESK_ROUTE) {
	throw new Error('application-desk is missing from AXE_PAGE_ROUTES');
}

async function seedState(page: Page, state: Record<string, string>) {
	await page.addInitScript((entries: Record<string, string>) => {
		for (const [key, value] of Object.entries(entries)) {
			localStorage.setItem(key, value);
		}
	}, state);
}

async function seedRoute(page: Page, route: AxePageRoute, theme: AxeTheme) {
	const state =
		route.setup === 'manual-studio' ? axeManualStudioState(theme) : axePublicState(theme);
	await seedState(page, state);
}

async function expectAxeClean(page: Page, routeId: string, theme: AxeTheme) {
	const results = await runAxeOnPage(page);
	const { failing, allowed, orphanSelectors } = partitionAxeViolations(
		results.violations,
		AXE_ROUTE_EXCEPTIONS,
		{ routeId, theme }
	);

	if (allowed.length > 0) {
		console.log(`axe exceptions on ${routeId} (${theme}):\n${formatAxeViolations(allowed)}`);
	}
	expect(
		formatOrphanSelectors(orphanSelectors),
		`orphan axe selectors on ${routeId} (${theme})`
	).toBe('');
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

test.describe('axe routes (Q-F0-4)', () => {
	for (const route of AXE_PAGE_ROUTES) {
		for (const theme of route.themes) {
			test(`${route.id} · ${theme}`, async ({ page }) => {
				await seedRoute(page, route, theme);
				await page.goto(route.path, { waitUntil: 'networkidle' });
				await expect(page.getByRole('heading', { name: route.readyHeading }).first()).toBeVisible();
				await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

				await expectAxeClean(page, route.id, theme);
			});
		}
	}
});

test('the template preview opens the readable sample with the keyboard', async ({ page }) => {
	const templates = AXE_PAGE_ROUTES.find((route) => route.id === 'templates')!;
	await seedRoute(page, templates, 'light');
	await page.goto(templates.path, { waitUntil: 'networkidle' });
	const preview = page.getByRole('button', { name: 'Preview sample CV for Harvard College' });
	await expect(preview).toBeVisible();
	await expect(preview).toHaveText('');
	await preview.press('Enter');
	const sample = page.getByRole('dialog', { name: 'Sample CV — Harvard College' });
	await expect(sample).toBeVisible();
	await expect(sample).toContainText('John Doe');
	await sample.getByRole('button', { name: 'Close', exact: true }).last().click();
	await expect(sample).toBeHidden();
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
			await expectAxeClean(page, wizard.id, theme);
		});
	}
});

test.describe('axe desk named surfaces (U-F0-8)', () => {
	const desk = studioCopy('en').desk;

	for (const theme of AXE_THEMES) {
		test(`application-desk draft · ${theme}`, async ({ page }) => {
			await seedState(page, axeManualStudioDraftState(theme));
			await page.goto(DESK_ROUTE.path, { waitUntil: 'networkidle' });
			await expect(
				page.getByRole('heading', { name: DESK_ROUTE.readyHeading }).first()
			).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
			await expect(page.getByRole('textbox', { name: desk.cvDraft })).toBeVisible({
				timeout: 15_000
			});
			await expect(page.getByRole('textbox', { name: desk.letterDraft })).toBeVisible();
			await expectAxeClean(page, DESK_ROUTE.id, theme);
		});

		test(`application-desk generating · ${theme}`, async ({ page }) => {
			await page.route('**/api/generate/cv', () => new Promise(() => {}));
			await seedState(page, axeManualStudioState(theme));
			await page.goto(DESK_ROUTE.path, { waitUntil: 'networkidle' });
			await expect(
				page.getByRole('heading', { name: DESK_ROUTE.readyHeading }).first()
			).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
			await page.getByRole('button', { name: desk.generateCv }).click();
			await expect(page.getByRole('progressbar', { name: desk.generatingCv })).toBeVisible();
			await expectAxeClean(page, DESK_ROUTE.id, theme);
		});
	}
});

test.describe('axe JobSpec desk 414px', () => {
	const desk = AXE_PAGE_ROUTES.find((route) => route.id === 'application-desk');
	if (!desk) {
		throw new Error('application-desk is missing from AXE_PAGE_ROUTES');
	}

	for (const theme of AXE_THEMES) {
		test(`${desk.id} · ${theme} · 414`, async ({ page }) => {
			await page.setViewportSize(AXE_JOBSPEC_NARROW_VIEWPORT);
			await seedRoute(page, desk, theme);
			await page.goto(desk.path, { waitUntil: 'networkidle' });
			await expect(page.getByRole('heading', { name: desk.readyHeading }).first()).toBeVisible();
			const showFacts = page.getByRole('button', { name: 'Show facts' });
			if (await showFacts.isVisible()) {
				await showFacts.click();
			}
			await expect(page.getByRole('heading', { name: 'Job posting requirements' })).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

			const results = await runAxeOnPage(page);
			const { failing, allowed, orphanSelectors } = partitionAxeViolations(
				results.violations,
				AXE_ROUTE_EXCEPTIONS,
				{ routeId: 'application-desk-jobspec', theme }
			);

			if (allowed.length > 0) {
				console.log(
					`axe exceptions on application-desk-jobspec (${theme}):\n${formatAxeViolations(allowed)}`
				);
			}
			expect(
				formatOrphanSelectors(orphanSelectors),
				`orphan axe selectors on application-desk-jobspec (${theme})`
			).toBe('');
			expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
			expect(failing).toEqual([]);
		});
	}
});
