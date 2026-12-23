import { expect, test } from '@playwright/test';

test.describe('Intro smoke', () => {
	test('landing shows brand and AI CTA', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { name: /Intro/i }).first()).toBeVisible();
		await expect(
			page.getByRole('link', { name: /Configure AI|Open studio/i }).first()
		).toBeVisible();
	});

	test('manual AI setup reaches studio', async ({ page }) => {
		// Wait for client hydration — SSR paints the wizard before onclick handlers attach.
		await page.goto('/setup/ai', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Connect your AI/i })).toBeVisible();

		const manual = page.getByRole('button', { name: /Manual only/i });
		const options = page.getByRole('list').filter({ has: manual });
		await expect(options.getByRole('listitem')).toHaveCount(4);
		await manual.press('Enter');
		await expect(page.getByText(/AI setup · 6 \/ 6/i)).toBeVisible();
		await page.getByRole('button', { name: 'Enter studio' }).click();
		await expect(page).toHaveURL(/\/app/, { timeout: 15_000 });
		await expect(page.getByRole('heading', { name: /Your applications/i })).toBeVisible();
		await expect(page.getByRole('navigation', { name: 'Studio' })).toBeVisible();
	});

	test('theme toggle cycles and persists dark mode', async ({ page }) => {
		await page.goto('/', { waitUntil: 'networkidle' });
		const toggle = page.getByRole('button', { name: /Theme:/i });
		await expect(toggle).toBeVisible();

		// Cycle until Dark (System → Light → Dark)
		for (let i = 0; i < 3; i++) {
			const theme = await page.locator('html').getAttribute('data-theme');
			if (theme === 'dark' && (await toggle.getAttribute('aria-label'))?.includes('Theme: Dark')) {
				break;
			}
			await toggle.click();
			await page.waitForTimeout(50);
		}
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect
			.poll(async () => page.evaluate(() => localStorage.getItem('intro-theme-v1')))
			.toBe('dark');

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	});
});

const connectionKey = 'intro-ai-connection-v1';

for (const locale of [
	{ lang: 'en', start: 'Manual comparison', enter: 'Enter studio', back: 'Back' },
	{ lang: 'pt', start: 'Comparação manual', enter: 'Entrar no estúdio', back: 'Voltar' }
] as const) {
	test(`landing offers Manual confirmation without saving (${locale.lang})`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 780 });
		await page.addInitScript(
			(lang) => localStorage.setItem('intro-studio-lang-v1', lang),
			locale.lang
		);
		await page.goto('/', { waitUntil: 'networkidle' });
		const start = page.getByRole('link', { name: locale.start, exact: true }).first();
		await expect(start).toBeVisible();
		await start.press('Enter');

		await expect(page.getByRole('heading', { name: locale.start, exact: true })).toBeVisible();
		const enter = page.getByRole('button', { name: locale.enter, exact: true });
		await expect(enter).toBeVisible();
		expect(await page.evaluate((key) => localStorage.getItem(key), connectionKey)).toBeNull();
		await expect(page.getByRole('button', { name: locale.back, exact: true })).toBeVisible();
		await enter.click();
		await expect(page).toHaveURL(/\/app\/?$/);
		await expect
			.poll(() =>
				page.evaluate((key) => {
					const stored = localStorage.getItem(key);
					return stored ? JSON.parse(stored).kind : null;
				}, connectionKey)
			)
			.toBe('manual');
	});
}

test('a Manual start link does not replace saved AI settings', async ({ page }) => {
	const existing = JSON.stringify({
		kind: 'local',
		provider: 'ollama',
		model: 'fixture-local',
		status: 'ready',
		endpoint: 'http://127.0.0.1:11434'
	});
	await page.addInitScript(
		({ key, existing }) => {
			if (!localStorage.getItem(key)) localStorage.setItem(key, existing);
		},
		{ key: connectionKey, existing }
	);
	await page.goto('/setup/ai?mode=manual', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Already connected' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Enter studio', exact: true })).toHaveCount(0);
	expect(await page.evaluate((key) => localStorage.getItem(key), connectionKey)).toBe(existing);
});

for (const locale of [
	{
		lang: 'en',
		open: 'Open studio',
		configure: 'Configure AI',
		heading: 'Your applications',
		profile: 'Import profile first'
	},
	{
		lang: 'pt',
		open: 'Abrir estúdio',
		configure: 'Configurar IA',
		heading: 'Suas candidaturas',
		profile: 'Importe o perfil primeiro'
	}
] as const) {
	test(`first-run offline studio requires no fake Manual connection (${locale.lang})`, async ({
		page
	}) => {
		await page.addInitScript(
			(lang) => localStorage.setItem('intro-studio-lang-v1', lang),
			locale.lang
		);
		await page.goto('/', { waitUntil: 'networkidle' });
		await expect(
			page.getByRole('link', { name: locale.configure, exact: true }).first()
		).toBeVisible();
		await page.getByRole('link', { name: locale.open, exact: true }).first().click();
		await expect(page.getByRole('heading', { name: locale.heading, exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: locale.configure, exact: true })).toBeVisible();
		expect(await page.evaluate((key) => localStorage.getItem(key), connectionKey)).toBeNull();
		await page.getByRole('link', { name: locale.profile, exact: true }).click();
		await expect(page).toHaveURL(/\/app\/profile/);
		expect(await page.evaluate((key) => localStorage.getItem(key), connectionKey)).toBeNull();
	});
}
