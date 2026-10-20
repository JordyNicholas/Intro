import { expect, test, type Page } from '@playwright/test';
import { HARNESS_CELL_COUNT, harnessCells } from '../src/lib/harness/matrix';
import {
	HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	HARNESS_VISUAL_NEGATIVE_CELL,
	HARNESS_VISUAL_VIEWPORT
} from '../src/lib/harness/visual';

const screenshotOpts = {
	animations: 'disabled' as const,
	caret: 'hide' as const,
	maxDiffPixelRatio: HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	scale: 'css' as const
};

async function openHarness(page: Page) {
	await page.route('**/*', async (route) => {
		const url = route.request().url();
		if (
			url.startsWith('http://127.0.0.1:') ||
			url.startsWith('http://localhost:') ||
			url.startsWith('ws://127.0.0.1:') ||
			url.startsWith('ws://localhost:')
		) {
			await route.continue();
			return;
		}
		await route.abort();
	});
	await page.goto('/dev/harness', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { name: 'Visual harness' })).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	await expect(page.locator('[data-harness-cell]')).toHaveCount(HARNESS_CELL_COUNT);
}

test.describe('harness visual baseline (U-F0-5)', () => {
	test.skip(process.platform !== 'linux', 'Baselines are Linux-only (CI / Ubuntu 24.04).');
	test.describe.configure({ mode: 'serial' });

	test.use({
		viewport: HARNESS_VISUAL_VIEWPORT,
		reducedMotion: 'reduce',
		baseURL: 'http://127.0.0.1:4317'
	});

	test('every cell matches the committed PNG', async ({ page }) => {
		test.setTimeout(180_000);
		await openHarness(page);
		const cells = harnessCells();
		expect(cells).toHaveLength(HARNESS_CELL_COUNT);

		for (const cell of cells) {
			const loc = page.locator(`[data-harness-cell="${cell.id}"]`);
			await loc.scrollIntoViewIfNeeded();
			await expect(loc).toHaveScreenshot(`${cell.id}.png`, screenshotOpts);
		}
	});

	test('a color or padding change fails the baseline', async ({ page }) => {
		test.skip(
			test.info().config.updateSnapshots === 'all' ||
				test.info().config.updateSnapshots === 'changed',
			'Do not write the mutated cell while updating snapshots.'
		);
		await openHarness(page);
		const loc = page.locator(`[data-harness-cell="${HARNESS_VISUAL_NEGATIVE_CELL}"]`);
		await loc.scrollIntoViewIfNeeded();
		await page.addStyleTag({
			content: `[data-harness-cell="${HARNESS_VISUAL_NEGATIVE_CELL}"] { background: #ff00ff !important; padding: 48px !important; }`
		});
		let failed = false;
		try {
			await expect(loc).toHaveScreenshot(`${HARNESS_VISUAL_NEGATIVE_CELL}.png`, screenshotOpts);
		} catch {
			failed = true;
		}
		expect(failed, 'injected color/padding must miss the committed PNG').toBe(true);
	});
});
