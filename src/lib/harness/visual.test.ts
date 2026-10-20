import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HARNESS_CELL_COUNT } from './matrix';
import {
	HARNESS_OVERFLOW_EXCEPTIONS,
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
	HARNESS_VISUAL_VIEWPORT,
	harnessVisualPixelBudget
} from './visual';

const root = resolve(import.meta.dirname, '../../..');
const spec = readFileSync(resolve(root, 'e2e/harness-visual.spec.ts'), 'utf8');
const playwright = readFileSync(resolve(root, 'playwright.config.ts'), 'utf8');
const ci = readFileSync(resolve(root, '.github/workflows/ci.yml'), 'utf8');
const regen = readFileSync(resolve(root, '.github/workflows/baseline-regen.yml'), 'utf8');
const pkg = readFileSync(resolve(root, 'package.json'), 'utf8');
const sheet = readFileSync(resolve(root, 'scripts/harness-contact-sheet.mjs'), 'utf8');

describe('harness visual baseline (U-F0-5)', () => {
	it('locks the 144-cell inventory and Playwright stability knobs', () => {
		expect(HARNESS_CELL_COUNT).toBe(144);
		expect(HARNESS_VISUAL_VIEWPORT).toEqual({ width: 1280, height: 800 });
		expect(HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO).toBe(0.002);
		expect(HARNESS_VISUAL_MAX_DIFF_PIXELS).toBe(64);
		expect(HARNESS_VISUAL_THRESHOLD).toBe(0.1);
		expect(HARNESS_VISUAL_THRESHOLD).toBeGreaterThanOrEqual(0.05);
		expect(HARNESS_VISUAL_THRESHOLD).toBeLessThanOrEqual(0.1);
		expect(spec).toContain('[data-harness-cell="${cell.id}"]');
		expect(spec).toContain('toHaveScreenshot');
		expect(spec).toContain("animations: 'disabled'");
		expect(spec).toContain("caret: 'hide'");
		expect(spec).toContain("reducedMotion: 'reduce'");
		expect(spec).toContain('document.fonts.ready');
		expect(spec).toContain('route.abort()');
		expect(spec).toContain('expect.soft');
		expect(spec).toContain('HARNESS_VISUAL_THRESHOLD');
		expect(playwright).toContain('{arg}-{platform}{ext}');
		expect(playwright).toContain('HARNESS_VISUAL_THRESHOLD');
		expect(playwright).toContain('HARNESS_VISUAL_MAX_DIFF_PIXELS');
		expect(spec).toContain('HARNESS_VISUAL_MAX_DIFF_PIXELS');
		expect(playwright).toContain("['html', { open: 'never' }]");
	});

	it('locks subtle negative cases and rejects missing-baseline / timeout', () => {
		expect(HARNESS_VISUAL_NEGATIVE_ACCENT).toBe('#3a6a8a');
		expect(HARNESS_VISUAL_NEGATIVE_ACCENT_CELL).toBe('btn-primary--default--light');
		expect(HARNESS_VISUAL_NEGATIVE_PADDING_CELL).toBe('chip-btn--default--light');
		expect(HARNESS_VISUAL_NEGATIVE_MARGIN_CELL).toBe('sample-cv-dialog--default--light');
		expect(HARNESS_VISUAL_NEGATIVE_CHIP_PADDING).toBe('1px calc(0.75rem + 1px)');
		expect(HARNESS_VISUAL_NEGATIVE_P_SELECTOR).toBe('.sample-cv-dialog p.text-xs');
		expect(HARNESS_VISUAL_NEGATIVE_P_MUTATION).toContain('letter-spacing');
		expect(HARNESS_VISUAL_NEGATIVE_P_MIN_PIXELS).toBe(100);
		expect(HARNESS_VISUAL_NEGATIVE_P_MAX_PIXELS).toBe(1778);
		expect(HARNESS_VISUAL_NEGATIVE_P_MIN_PIXELS).toBeGreaterThan(HARNESS_VISUAL_MAX_DIFF_PIXELS);
		expect(spec).toContain('HARNESS_VISUAL_NEGATIVE_ACCENT_CELL');
		expect(spec).toContain('HARNESS_VISUAL_NEGATIVE_PADDING_CELL');
		expect(spec).toContain('HARNESS_VISUAL_NEGATIVE_MARGIN_CELL');
		expect(spec).toContain('HARNESS_VISUAL_NEGATIVE_P_SELECTOR');
		expect(spec).toContain('pixelDiffCount');
		expect(spec).not.toContain('.sample-cv-dialog p {');
		expect(spec).toContain('isPixelDiffError');
		expect(spec).toContain("Snapshot doesn't exist");
		expect(spec).toContain('\\d+ pixels? \\(ratio [\\d.]+ of all image pixels\\) are different');
		expect(spec).not.toContain('HARNESS_VISUAL_NEGATIVE_CELL');
		expect(spec).not.toContain('background: #ff00ff');
		expect(spec).not.toContain('padding: 48px');
	});

	it('publishes html report, test-results, and a 144-cell contact sheet', () => {
		expect(ci).toContain('path: test-results');
		expect(ci).toContain('playwright-report');
		expect(ci).toContain('harness-contact-sheet');
		expect(ci).toContain('e2e/harness-visual-contact-sheet.png');
		expect(ci).toContain('bun run test:e2e:visual:sheet');
		expect(pkg).toContain('"@playwright/test": "1.63.0"');
		expect(pkg).not.toContain('"@playwright/test": "^1.63.0"');
		expect(sheet).toContain('144');
		expect(sheet).toContain('contact-sheet');
		expect(sheet).toContain('height: auto');
		expect(sheet).toContain('align-items: start');
		expect(sheet).toContain('maxDiffPixels 64');
		expect(sheet).toContain('CONTACT_SHEET_MANIFEST');
		expect(sheet).toContain('contactSheetManifest');
	});

	it('fails when cell content overflows, with named exceptions only', () => {
		expect(spec).toContain('cell content does not overflow the cell box');
		expect(spec).toContain('scrollWidth');
		expect(spec).toContain('scrollHeight');
		expect(spec).toContain('overflowLeft');
		expect(spec).toContain('overflowTop');
		expect(spec).toContain('every cell box is integer px');
		expect(spec).toContain('harnessOverflowException');
		expect(spec).toContain('data-harness-span');
		expect(spec).not.toContain('data-harness-snapped');
		expect(spec).not.toContain('data-harness-snap-corrections');
		for (const row of HARNESS_OVERFLOW_EXCEPTIONS) {
			expect(row.id.length, row.cell).toBeGreaterThan(0);
			expect(row.reason.length, row.id).toBeGreaterThan(0);
			expect(row.cell.length, row.id).toBeGreaterThan(0);
		}
	});

	it('splits compare (e2e) from maintainer regen', () => {
		expect(ci).toContain('bun run test:e2e');
		expect(ci).not.toContain('test:e2e:visual:update');
		expect(regen).toContain('workflow_dispatch:');
		expect(regen).toContain('bun run test:e2e:visual:update');
		expect(regen).toContain('ubuntu-24.04');
	});

	it('Playwright 1.63 takes the stricter of maxDiffPixels and the ratio budget', () => {
		const core = readFileSync(
			resolve(root, 'node_modules/playwright-core/lib/coreBundle.js'),
			'utf8'
		);
		expect(pkg).toContain('"@playwright/test": "1.63.0"');
		expect(core).toContain('maxDiffPixels = Math.min(maxDiffPixels1, maxDiffPixels2)');
		expect(core).toContain(
			'options.maxDiffPixelRatio !== void 0 ? expected.width * expected.height * options.maxDiffPixelRatio'
		);
		expect(harnessVisualPixelBudget(264, 128)).toBe(64);
		expect(harnessVisualPixelBudget(264, 128)).toBeLessThan(264 * 128 * 0.002);
		expect(harnessVisualPixelBudget(1104, 884)).toBe(64);
		expect(1104 * 884 * 0.002).toBeGreaterThan(64);
	});
});
