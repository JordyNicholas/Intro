import { expect, test, type Page } from '@playwright/test';
import { HARNESS_CELL_COUNT, harnessCells } from '../src/lib/harness/matrix';
import {
	HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	HARNESS_VISUAL_NEGATIVE_ACCENT,
	HARNESS_VISUAL_NEGATIVE_ACCENT_CELL,
	HARNESS_VISUAL_NEGATIVE_CHIP_PADDING,
	HARNESS_VISUAL_NEGATIVE_PADDING_CELL,
	HARNESS_VISUAL_THRESHOLD,
	HARNESS_VISUAL_VIEWPORT
} from '../src/lib/harness/visual';

const screenshotOpts = {
	animations: 'disabled' as const,
	caret: 'hide' as const,
	maxDiffPixelRatio: HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	threshold: HARNESS_VISUAL_THRESHOLD,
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

function isPixelDiffError(err: unknown): boolean {
	const text = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
	const hasPixelDiff = /pixels?[\s\S]{0,80}differ|ratio \d/i.test(text);
	if (!hasPixelDiff) return false;
	if (/Snapshot doesn't exist|A snapshot doesn't exist/i.test(text)) return false;
	return true;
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
			await expect.soft(loc).toHaveScreenshot(`${cell.id}.png`, screenshotOpts);
		}
	});

	test('a subtle accent or padding change fails with a pixel-diff', async ({ page }) => {
		test.skip(
			test.info().config.updateSnapshots === 'all' ||
				test.info().config.updateSnapshots === 'changed',
			'Do not write the mutated cell while updating snapshots.'
		);
		await openHarness(page);

		const cases = [
			{
				name: 'accent',
				cell: HARNESS_VISUAL_NEGATIVE_ACCENT_CELL,
				css: `[data-harness-cell="${HARNESS_VISUAL_NEGATIVE_ACCENT_CELL}"] { --accent: ${HARNESS_VISUAL_NEGATIVE_ACCENT} !important; }`
			},
			{
				name: 'padding',
				cell: HARNESS_VISUAL_NEGATIVE_PADDING_CELL,
				css: `[data-harness-cell="${HARNESS_VISUAL_NEGATIVE_PADDING_CELL}"] .chip-btn { padding: ${HARNESS_VISUAL_NEGATIVE_CHIP_PADDING} !important; }`
			}
		] as const;

		for (const row of cases) {
			const loc = page.locator(`[data-harness-cell="${row.cell}"]`);
			await loc.scrollIntoViewIfNeeded();
			const tag = await page.addStyleTag({ content: row.css });
			let err: unknown;
			try {
				await expect(loc).toHaveScreenshot(`${row.cell}.png`, screenshotOpts);
			} catch (caught) {
				err = caught;
			}
			await tag.evaluate((el) => el.remove());
			expect(err, `${row.name}: expected a screenshot mismatch`).toBeTruthy();
			expect(
				isPixelDiffError(err),
				`${row.name}: must be a pixel/ratio diff, not timeout or missing baseline\n${err instanceof Error ? err.message : String(err)}`
			).toBe(true);
		}
	});
});
