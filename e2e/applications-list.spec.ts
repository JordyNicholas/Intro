import { expect, test } from '@playwright/test';
import { createApplication, emptyJobTarget } from '../src/lib/domain/application';

const rows = Array.from({ length: 61 }, (_, i) => ({
	...createApplication({
		job: emptyJobTarget({
			jobTitle: `Engineer ${String(i).padStart(2, '0')}`,
			companyName: i === 60 ? 'Other' : 'Café',
			rawText: 'Build and maintain reliable applications in TypeScript.'
		}),
		outputs: ['cv']
	}),
	id: `example-${i}`,
	createdAt: '2026-11-01T12:00:00Z',
	updatedAt: '2026-11-04T12:00:00Z'
}));

test.beforeEach(async ({ page }) => {
	await page.addInitScript(
		({ rows }) => {
			localStorage.setItem(
				'intro-ai-connection-v1',
				JSON.stringify({ kind: 'manual', status: 'manual' })
			);
			localStorage.setItem('intro-applications-v1', JSON.stringify(rows));
		},
		{ rows }
	);
});

test('scoped filtering, sorting, keyboard and pointer navigation, and list restoration', async ({
	page
}) => {
	await page.goto('/app');
	const list = page.getByRole('list', { name: 'Your applications' });
	await expect(list.getByRole('link')).toHaveCount(20);
	await page.getByLabel('Search company or position').fill('cafe');
	await page.getByLabel('Sort by').selectOption('position');
	const filters = page.getByRole('button', { name: 'Filters', exact: true });
	await filters.click();
	let panel = page.getByRole('dialog', { name: 'Filter applications' });
	await panel.getByRole('searchbox', { name: 'Company' }).fill('café');
	await panel.getByRole('button', { name: 'Apply filters' }).click();
	await expect(page.getByRole('button', { name: 'Filters, 1 applied' })).toBeFocused();
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByText('Page 2 of 3', { exact: true })).toBeVisible();
	await list
		.getByRole('link', { name: /Engineer 20/ })
		.locator('time')
		.click();
	await expect(page).toHaveURL(/\/app\/applications\/example-20$/);
	await expect(page.getByRole('heading', { name: /Engineer 20/ })).toBeVisible();
	await page.goBack();
	await expect(page.getByText('Page 2 of 3', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Search company or position')).toHaveValue('cafe');
	await expect(list.getByRole('link', { name: /Engineer 20/ })).toBeFocused();
	await expect(page.getByRole('button', { name: 'Filters, 1 applied' })).toBeVisible();
	await expect(page.locator('html')).not.toHaveAttribute('data-nav-surface', 'applications');
	await page.getByRole('button', { name: 'Filters, 1 applied' }).click();
	panel = page.getByRole('dialog', { name: 'Filter applications' });
	await panel.getByRole('button', { name: 'Clear', exact: true }).press('Enter');
	await expect(panel).toBeHidden();
	await expect(filters).toBeFocused();
	await expect(page.getByLabel('Search company or position')).toHaveValue('cafe');
	await page.getByLabel('Rows per page').selectOption('50');
	await expect(list.getByRole('link')).toHaveCount(50);
	await list.getByRole('link', { name: /Engineer 01/ }).press('Enter');
	await expect(page).toHaveURL(/\/app\/applications\/example-1$/);
});

test('Ink & Signal modes and reduced motion at narrow and desktop widths', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	await page.goto('/app');
	await expect(page.getByRole('list', { name: 'Your applications' }).getByRole('link')).toHaveCount(
		20
	);
	const browse = page.getByRole('button', { name: 'Browse' });
	await browse.click();
	const drawer = page.getByRole('dialog', { name: 'Browse' });
	await expect(drawer).toHaveCSS('background-color', 'rgb(29, 37, 68)');
	await expect(drawer.getByRole('link', { name: 'Applications' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await page.keyboard.press('Escape');
	await expect(browse).toBeFocused();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	await page.setViewportSize({ width: 1100, height: 800 });
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	const nav = page.getByRole('navigation', { name: 'Studio' });
	await expect(nav.getByRole('link', { name: 'Work: Applications', exact: true })).toHaveText(
		'Work'
	);
	await expect(nav.locator('..')).toHaveCSS('background-color', 'rgb(17, 22, 38)');
	await page.getByRole('button', { name: 'Expand navigation' }).press('Enter');
	await expect(nav.getByRole('link', { name: 'Applications', exact: true })).toHaveText(
		'Applications'
	);
	await page.getByRole('button', { name: 'PT', exact: true }).press('Enter');
	const localizedNav = page.getByRole('navigation', { name: 'Estúdio', exact: true });
	await expect(localizedNav.getByRole('link', { name: 'Candidaturas', exact: true })).toHaveText(
		'Candidaturas'
	);
	await page.getByRole('button', { name: 'Recolher navegação' }).press('Enter');
	await expect(
		localizedNav.getByRole('link', { name: 'Vagas: Candidaturas', exact: true })
	).toHaveText('Vagas');
	await page.getByRole('button', { name: 'EN', exact: true }).press('Enter');
	const list = page.getByRole('list', { name: 'Your applications' });
	await expect
		.poll(() => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
		.toBe(true);
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByText('Page 2 of 4', { exact: true })).toBeVisible();
	// The global reduced-motion reset can leave an imperceptible 0.01 ms
	// color transition. Check that the results do not move or visibly animate.
	const motion = await list.evaluate((el) => ({
		transform: getComputedStyle(el).transform,
		visibleAnimations: el.getAnimations().filter((a) => Number(a.effect?.getTiming().duration) > 1)
			.length
	}));
	expect(motion).toEqual({ transform: 'none', visibleAnimations: 0 });
});
