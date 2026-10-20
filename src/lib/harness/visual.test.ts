import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HARNESS_CELL_COUNT } from './matrix';
import { HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO, HARNESS_VISUAL_VIEWPORT } from './visual';

const root = resolve(import.meta.dirname, '../../..');
const spec = readFileSync(resolve(root, 'e2e/harness-visual.spec.ts'), 'utf8');
const playwright = readFileSync(resolve(root, 'playwright.config.ts'), 'utf8');

describe('harness visual baseline (U-F0-5)', () => {
	it('locks the 144-cell inventory and Playwright stability knobs', () => {
		expect(HARNESS_CELL_COUNT).toBe(144);
		expect(HARNESS_VISUAL_VIEWPORT).toEqual({ width: 1280, height: 800 });
		expect(HARNESS_VISUAL_MAX_DIFF_PIXEL_RATIO).toBe(0.002);
		expect(spec).toContain('[data-harness-cell="${cell.id}"]');
		expect(spec).toContain('toHaveScreenshot');
		expect(spec).toContain("animations: 'disabled'");
		expect(spec).toContain("caret: 'hide'");
		expect(spec).toContain("reducedMotion: 'reduce'");
		expect(spec).toContain('document.fonts.ready');
		expect(spec).toContain('route.abort()');
		expect(spec).toContain('HARNESS_VISUAL_NEGATIVE_CELL');
		expect(spec).toContain('background: #ff00ff');
		expect(playwright).toContain('{arg}-{platform}{ext}');
	});
});
