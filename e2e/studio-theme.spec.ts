import { expect, test } from '@playwright/test';
import { axeManualStudioState, axePublicState } from '../src/lib/testing/axe-routes';

const surfaces = [
	['/setup/ai', 'Connect your AI'],
	['/app/profile', 'Jane Doe'],
	['/app/templates', 'CV models'],
	['/app/applications/new', 'Target the job']
] as const;

for (const [theme, canvas, surface] of [
	['light', 'rgb(248, 245, 239)', 'rgb(255, 255, 255)'],
	['dark', 'rgb(23, 29, 45)', 'rgb(35, 45, 69)']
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
	await expect(page.locator('[aria-current="step"]')).toContainText('1. Kind');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await page.getByRole('button', { name: /Manual only/ }).click();
	await expect(page.getByRole('button', { name: 'Enter studio' })).toBeVisible();
	await page.getByRole('button', { name: 'Enter studio' }).click();
	await expect(page).toHaveURL(/\/app$/);
});
