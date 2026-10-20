import { expect, test, type Page } from '@playwright/test';
import { HARNESS_CELL_COUNT, harnessCellSpansRow, harnessCells } from '../src/lib/harness/matrix';
import { overflowSides, rectHasFraction } from '../src/lib/harness/layout';
import {
	harnessOverflowException,
	HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO,
	HARNESS_VISUAL_MAX_DIFF_PIXELS,
	HARNESS_VISUAL_NEGATIVE_ACCENT,
	HARNESS_VISUAL_NEGATIVE_ACCENT_CELL,
	HARNESS_VISUAL_NEGATIVE_CHIP_PADDING,
	HARNESS_VISUAL_NEGATIVE_MARGIN_CELL,
	HARNESS_VISUAL_NEGATIVE_P_MAX_PIXELS,
	HARNESS_VISUAL_NEGATIVE_P_MIN_PIXELS,
	HARNESS_VISUAL_NEGATIVE_P_MUTATION,
	HARNESS_VISUAL_NEGATIVE_P_SELECTOR,
	HARNESS_VISUAL_NEGATIVE_PADDING_CELL,
	HARNESS_VISUAL_THRESHOLD,
	HARNESS_VISUAL_VIEWPORT
} from '../src/lib/harness/visual';

const screenshotOpts = {
	animations: 'disabled' as const,
	caret: 'hide' as const,
	maxDiffPixels: HARNESS_VISUAL_MAX_DIFF_PIXELS,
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
	if (/Snapshot doesn't exist|A snapshot doesn't exist/i.test(text)) return false;
	return /\d+ pixels? \(ratio [\d.]+ of all image pixels\) are different/.test(text);
}

function pixelDiffCount(err: unknown): number | null {
	const text = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
	const match = /(\d+) pixels? \(ratio [\d.]+ of all image pixels\) are different/.exec(text);
	return match ? Number(match[1]) : null;
}

test.describe('harness visual baseline (U-F0-5)', () => {
	test.skip(process.platform !== 'linux', 'Baselines are Linux-only (CI / Ubuntu 24.04).');
	test.describe.configure({ mode: 'serial' });

	test.use({
		viewport: HARNESS_VISUAL_VIEWPORT,
		reducedMotion: 'reduce',
		baseURL: 'http://127.0.0.1:4317'
	});

	test('cell content does not overflow the cell box', async ({ page }) => {
		await openHarness(page);
		const rows = await page.evaluate(() => {
			const tolerance = 1;
			return [...document.querySelectorAll<HTMLElement>('[data-harness-cell]')].map((cell) => {
				const body = cell.querySelector<HTMLElement>('.harness-cell__body') ?? cell;
				const descendants = [...cell.querySelectorAll<HTMLElement>('*')];
				const scrollWidth = Math.max(
					cell.scrollWidth,
					body.scrollWidth,
					...descendants.map((node) => node.scrollWidth)
				);
				const scrollHeight = Math.max(
					cell.scrollHeight,
					body.scrollHeight,
					...descendants.map((node) => node.scrollHeight)
				);
				const cellBox = cell.getBoundingClientRect();
				const boxes = [cell, body, ...descendants].map((node) => {
					const box = node.getBoundingClientRect();
					return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
				});
				const union = boxes.reduce(
					(acc, box) => ({
						left: Math.min(acc.left, box.left),
						top: Math.min(acc.top, box.top),
						right: Math.max(acc.right, box.right),
						bottom: Math.max(acc.bottom, box.bottom)
					}),
					boxes[0]
				);
				return {
					id: cell.getAttribute('data-harness-cell') ?? '',
					span: cell.getAttribute('data-harness-span'),
					clientWidth: cell.clientWidth,
					clientHeight: cell.clientHeight,
					scrollWidth,
					scrollHeight,
					overflowX: scrollWidth > cell.clientWidth + tolerance,
					overflowY: scrollHeight > cell.clientHeight + tolerance,
					overflowLeft: union.left < cellBox.left - tolerance,
					overflowTop: union.top < cellBox.top - tolerance,
					overflowRight: union.right > cellBox.right + tolerance,
					overflowBottom: union.bottom > cellBox.bottom + tolerance,
					cellBox: {
						left: cellBox.left,
						top: cellBox.top,
						right: cellBox.right,
						bottom: cellBox.bottom
					},
					union
				};
			});
		});

		expect(rows).toHaveLength(HARNESS_CELL_COUNT);
		const unexpected: string[] = [];
		for (const row of rows) {
			const sides = overflowSides(row.cellBox, row.union);
			if ((row.overflowX || sides.includes('right')) && !harnessOverflowException(row.id, 'x')) {
				unexpected.push(
					`${row.id}: scrollWidth ${row.scrollWidth} > clientWidth ${row.clientWidth}`
				);
			}
			if ((row.overflowY || sides.includes('bottom')) && !harnessOverflowException(row.id, 'y')) {
				unexpected.push(
					`${row.id}: scrollHeight ${row.scrollHeight} > clientHeight ${row.clientHeight}`
				);
			}
			if (row.overflowLeft && !harnessOverflowException(row.id, 'x')) {
				unexpected.push(`${row.id}: content overflows left of the cell box`);
			}
			if (row.overflowTop && !harnessOverflowException(row.id, 'y')) {
				unexpected.push(`${row.id}: content overflows top of the cell box`);
			}
		}
		expect(unexpected, unexpected.join('\n')).toEqual([]);

		const spanned = harnessCells().filter(harnessCellSpansRow);
		expect(spanned).toHaveLength(15);
		for (const cell of spanned) {
			const row = rows.find((item) => item.id === cell.id);
			expect(row?.span, cell.id).toBe('row');
		}
	});

	test('every cell box is integer px', async ({ page }) => {
		await openHarness(page);
		const bad = await page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>('[data-harness-cell]')].flatMap((cell) => {
				const box = cell.getBoundingClientRect();
				const keys = (['x', 'y', 'width', 'height'] as const).filter(
					(key) => !Number.isInteger(box[key])
				);
				if (keys.length === 0) return [];
				const id = cell.getAttribute('data-harness-cell') ?? '';
				return [`${id} ${keys.join(',')}: ${box.x},${box.y},${box.width},${box.height}`];
			})
		);
		expect(bad, bad.join('\n')).toEqual([]);
		expect(
			rectHasFraction({ x: 24.4, y: 80, width: 264, height: 128 }),
			'helper must treat a fractional x as a failure'
		).toBe(true);
	});

	test('every cell matches the committed PNG', async ({ page }) => {
		test.setTimeout(180_000);
		await openHarness(page);
		const cells = harnessCells();
		expect(cells).toHaveLength(HARNESS_CELL_COUNT);

		for (const cell of cells) {
			const loc = page.locator(`[data-harness-cell="${cell.id}"]`);
			await loc.scrollIntoViewIfNeeded();
			await loc.evaluate((el) => {
				const top = el.getBoundingClientRect().top;
				const frac = top - Math.round(top);
				if (frac !== 0) window.scrollBy(0, frac);
			});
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
			},
			{
				name: 'wide-p',
				cell: HARNESS_VISUAL_NEGATIVE_MARGIN_CELL,
				css: `[data-harness-cell="${HARNESS_VISUAL_NEGATIVE_MARGIN_CELL}"] ${HARNESS_VISUAL_NEGATIVE_P_SELECTOR} { ${HARNESS_VISUAL_NEGATIVE_P_MUTATION} !important; }`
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
			if (row.name === 'wide-p') {
				const count = pixelDiffCount(err);
				expect(count, `${row.name}: parse pixel count from ${String(err)}`).not.toBeNull();
				expect(count!).toBeGreaterThanOrEqual(HARNESS_VISUAL_NEGATIVE_P_MIN_PIXELS);
				expect(count!).toBeLessThanOrEqual(HARNESS_VISUAL_NEGATIVE_P_MAX_PIXELS);
			}
		}
	});
});
