import { expect, test } from '@playwright/test';
import { axeManualStudioState, axePublicState } from '../src/lib/testing/axe-routes';

const surfaces = [
	['/setup/ai', 'Connect your AI'],
	['/app/profile', 'Jane Doe'],
	['/app/templates', 'CV models'],
	['/app/applications/new', 'Target the job']
] as const;

for (const [theme, canvas, surface] of [
	['light', 'rgb(248, 245, 239)', 'rgb(29, 37, 68)'],
	['dark', 'rgb(23, 29, 45)', 'rgb(17, 22, 38)']
] as const) {
	test(`studio entry surfaces share the ${theme} palette and type`, async ({ page }) => {
		await page.setViewportSize({ width: 1672, height: 816 });
		await page.addInitScript(
			({ empty, studio }) => {
				const data = location.pathname === '/setup/ai' ? empty : studio;
				for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
			},
			{ empty: axePublicState(theme), studio: axeManualStudioState(theme) }
		);

		for (const [path, title] of surfaces) {
			await page.goto(path, { waitUntil: 'networkidle' });
			const heading = page.getByRole('heading', { level: 1, name: title, exact: true });
			await expect(heading).toBeVisible();
			await expect(page.locator('.ink-signal')).toHaveCSS('background-color', canvas);
			await expect(page.locator('.studio-header')).toHaveCSS('background-color', surface);
			await expect(heading).toHaveCSS('font-family', /Intro Baskerville/);
			await expect.poll(async () => (await heading.boundingBox())?.x ?? 0).toBeGreaterThan(70);
			await expect.poll(async () => (await heading.boundingBox())?.x ?? Infinity).toBeLessThan(185);
		}

		const templates = page.getByRole('link', { name: 'Templates', exact: true }).locator('span');
		const label = await templates.evaluate((node) => ({
			width: node.clientWidth,
			content: node.scrollWidth,
			whiteSpace: getComputedStyle(node).whiteSpace
		}));
		expect(label.whiteSpace).toBe('nowrap');
		expect(label.width).toBeGreaterThanOrEqual(label.content);
	});
}

test('setup stays usable in a 390px window and marks the current step', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Browse' })).toBeVisible();
	await expect(page.locator('.studio-header .studio-lang--chrome svg')).toBeVisible();
	await expect(page.locator('[aria-current="step"]')).toContainText('1. Kind');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await page.getByRole('button', { name: /Manual only/ }).click();
	await expect(page.getByRole('button', { name: 'Enter studio' })).toBeVisible();
	await page.getByRole('button', { name: 'Enter studio' }).click();
	await expect(page).toHaveURL(/\/app$/);
});

test('model picker shows selection across the row and pages below the results', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	await page.route('**/api/ai/cli-models?*', (route) =>
		route.fulfill({
			json: {
				ok: true,
				models: Array.from({ length: 12 }, (_, i) => ({
					id: 'fixture-' + i,
					label: 'Sample model ' + i
				}))
			}
		})
	);
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^CLI / }).click();
	await page.getByRole('button', { name: /^Cursor CLI/ }).click();
	await page.getByRole('button', { name: 'Continue', exact: true }).click();
	const results = page.locator('.studio-model-scroll');
	const footer = page.getByRole('navigation', { name: 'Model pages' });
	await expect(results.getByRole('button', { pressed: true })).toContainText('Sample model 0');
	const second = results.getByRole('button', { name: /^Sample model 1 fixture-1 / });
	await second.press('Enter');
	await expect(second).toHaveAttribute('aria-pressed', 'true');
	await expect(second).toHaveCSS('background-color', 'rgb(49, 61, 101)');
	expect(
		await footer.evaluate((el) =>
			Boolean(el.previousElementSibling?.matches('.studio-model-scroll'))
		)
	).toBe(true);
	await footer.getByRole('button', { name: 'Next' }).click();
	await expect(footer).toContainText('2 / 2');
	await expect(results.getByRole('button')).toHaveCount(4);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('round confirmation notices expire without dismissing the current connection', async ({
	page
}) => {
	await page.addInitScript((data) => {
		for (const [key, value] of Object.entries(data)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, axeManualStudioState('dark'));
	await page.goto('/app/templates', { waitUntil: 'networkidle' });
	await page
		.getByRole('button', { name: /^Use as default/ })
		.first()
		.click();
	const confirmation = page.locator('.notice[data-tone="ok"]');
	await expect(confirmation).toContainText('Default template set to');
	await expect(confirmation).toHaveCSS('border-radius', '16px');
	await expect(confirmation).toHaveCount(0, { timeout: 6500 });
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	const current = page.locator('.setup-panel .status-note');
	await expect(current).toBeVisible();
	await expect(current).toHaveCSS('border-radius', '16px');
});
