/** Playwright viewport for the U-F0-5 harness baseline. */
export const HARNESS_VISUAL_VIEWPORT = { width: 1280, height: 800 } as const;

/**
 * Low ratio for Linux Chromium antialiasing of Roboto Flex Variable.
 * A 264×128 cell is 33_792 pixels; 0.2% is ~67.6 fringe pixels.
 * A wide sample-cv-dialog cell is far larger, so this ratio alone
 * would hide a +2px margin on a component `<p>`.
 */
export const HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO = 0.002;

/**
 * Absolute cap. Playwright 1.63 (`playwright-core` `compareImages`) sets the
 * allowed count to `Math.min(maxDiffPixels, width * height * maxDiffPixelRatio)`
 * when both options are set — the stricter of the two wins.
 *
 * 64 is just under the 0.002 budget of the smallest 264×128 cell (≈67.6), so
 * it is the effective budget on every cell. Calibrated against antialias
 * noise on Ubuntu 24.04 + Playwright 1.63 Chromium: three full 144-cell
 * compares plus one run with both budgets at 0; observed max mismatch **0**.
 * 64 is headroom (half the small-cell ratio budget is ~34), not measured noise.
 */
export const HARNESS_VISUAL_MAX_DIFF_PIXELS = 64;

/**
 * pixelmatch YIQ threshold. Playwright default is 0.2, which lets
 * `--accent` #276389 → #4384a8 pass. 0.1 is the top of the 0.05–0.1
 * band that fails that token shift (QA #91) without treating Roboto Flex
 * fringe as a full-pixel change.
 */
export const HARNESS_VISUAL_THRESHOLD = 0.1;

export const HARNESS_VISUAL_NEGATIVE_ACCENT_CELL = 'btn-primary--default--light';
export const HARNESS_VISUAL_NEGATIVE_PADDING_CELL = 'chip-btn--default--light';
export const HARNESS_VISUAL_NEGATIVE_MARGIN_CELL = 'sample-cv-dialog--default--light';
export const HARNESS_VISUAL_NEGATIVE_ACCENT = '#4384a8';
/** chip-btn uses Uno `px-3` (0.75rem); this is +1px on every side. */
export const HARNESS_VISUAL_NEGATIVE_CHIP_PADDING = '1px calc(0.75rem + 1px)';
/** Extra block margin on a product `<p>` inside the wide dialog cell. */
export const HARNESS_VISUAL_NEGATIVE_P_MARGIN = '2px';

/** Playwright 1.63 effective pixel budget when both knobs are set. */
export function harnessVisualPixelBudget(width: number, height: number): number {
	return Math.min(
		HARNESS_VISUAL_MAX_DIFF_PIXELS,
		width * height * HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO
	);
}

export type HarnessOverflowException = {
	id: string;
	cell: string;
	axis: 'x' | 'y' | 'both';
	reason: string;
};

/**
 * Named waivers for the clip test. A cell whose content scrollWidth/Height
 * exceeds the cell box fails unless listed here with a reason.
 */
export const HARNESS_OVERFLOW_EXCEPTIONS: readonly HarnessOverflowException[] = [];

export function harnessOverflowException(
	cellId: string,
	axis: 'x' | 'y'
): HarnessOverflowException | undefined {
	return HARNESS_OVERFLOW_EXCEPTIONS.find(
		(row) => row.cell === cellId && (row.axis === 'both' || row.axis === axis)
	);
}
