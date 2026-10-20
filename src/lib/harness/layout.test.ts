import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { forbiddenHarnessMeasures } from './css-rules';
import {
	HARNESS_BODY_MIN_HEIGHT_PX,
	HARNESS_CAPTION_LINE_PX,
	HARNESS_CAPTION_SIZE_PX,
	HARNESS_CELL_GAP_PX,
	HARNESS_CELL_INNER_GAP_PX,
	HARNESS_CELL_MIN_HEIGHT_PX,
	HARNESS_CELL_PADDING_PX,
	HARNESS_CELL_WIDTH_PX,
	HARNESS_LINE_HEIGHT_PX,
	HARNESS_META_LINE_PX,
	HARNESS_META_SIZE_PX,
	HARNESS_PAGE_PAD_X_PX,
	HARNESS_PAGE_PAD_Y_PX,
	HARNESS_PAGE_WIDTH_PX,
	HARNESS_SECTION_GAP_PX,
	HARNESS_TITLE_LINE_PX,
	HARNESS_TITLE_SIZE_PX,
	fractionalRectKeys,
	isIntegerNumber,
	overflowSides,
	rectHasFraction,
	unionSides
} from './layout';

const root = resolve(import.meta.dirname, '../../..');
const harnessDir = resolve(root, 'src/lib/harness');
const grid = readFileSync(resolve(harnessDir, 'HarnessGrid.svelte'), 'utf8');
const gridCss = readFileSync(resolve(harnessDir, 'grid.css'), 'utf8');
const page = readFileSync(resolve(root, 'src/routes/dev/harness/+page.svelte'), 'utf8');
const pageCss = readFileSync(resolve(harnessDir, 'page.css'), 'utf8');
const spec = readFileSync(resolve(root, 'e2e/harness-visual.spec.ts'), 'utf8');

describe('harness integer-px layout', () => {
	it('locks integer constants used by the imported CSS', () => {
		const constants = [
			HARNESS_CELL_WIDTH_PX,
			HARNESS_CELL_GAP_PX,
			HARNESS_CELL_PADDING_PX,
			HARNESS_CELL_INNER_GAP_PX,
			HARNESS_CELL_MIN_HEIGHT_PX,
			HARNESS_SECTION_GAP_PX,
			HARNESS_PAGE_WIDTH_PX,
			HARNESS_PAGE_PAD_X_PX,
			HARNESS_PAGE_PAD_Y_PX,
			HARNESS_LINE_HEIGHT_PX,
			HARNESS_TITLE_SIZE_PX,
			HARNESS_TITLE_LINE_PX,
			HARNESS_META_SIZE_PX,
			HARNESS_META_LINE_PX,
			HARNESS_CAPTION_SIZE_PX,
			HARNESS_CAPTION_LINE_PX,
			HARNESS_BODY_MIN_HEIGHT_PX
		];
		for (const value of constants) {
			expect(isIntegerNumber(value)).toBe(true);
			expect(value).toBeGreaterThan(0);
		}
		expect(HARNESS_CELL_WIDTH_PX).toBe(264);
		expect(grid).toContain("import './grid.css'");
		expect(grid).not.toContain('<style');
		expect(grid).not.toContain('{@html}');
		expect(grid).not.toContain('calc-size');
		expect(grid).not.toContain('snapHarnessCellRects');
		expect(grid).not.toContain('data-harness-snapped');
		expect(page).toContain('$lib/harness/page.css');
		expect(page).not.toContain('<style');
		expect(gridCss).toContain(`--harness-cell-width: ${HARNESS_CELL_WIDTH_PX}px`);
		expect(gridCss).toContain(`height: ${HARNESS_CELL_MIN_HEIGHT_PX}px`);
		expect(pageCss).toContain(`width: ${HARNESS_PAGE_WIDTH_PX}px`);
		expect(pageCss).toContain(`padding: ${HARNESS_PAGE_PAD_Y_PX}px ${HARNESS_PAGE_PAD_X_PX}px`);
		expect(pageCss).toContain('line-height: 20px');
		expect(pageCss).toContain('height: 36px');
		expect(pageCss).toContain('margin: 0');
		expect(pageCss).not.toMatch(/\.harness-page\s+p\b/);
		expect(pageCss).not.toMatch(/\.harness-page\s+h1\b/);
		expect(gridCss).not.toContain('minmax(16rem, 1fr)');
		expect(gridCss).not.toContain('calc-size');
	});

	it('fails when harness CSS uses rem, em, % or a fractional measure', () => {
		expect(
			forbiddenHarnessMeasures(
				'.cell { padding: 0.85rem; margin: 1em; width: 50%; height: 128.5px; }'
			)
		).toEqual([
			'.cell { padding: 0.85rem } (rem)',
			'.cell { margin: 1em } (em)',
			'.cell { width: 50% } (%)',
			'.cell { height: 128.5px } (fractional px)'
		]);
		expect(forbiddenHarnessMeasures('.cell { line-height: 1.55; }')).toEqual([
			'.cell { line-height: 1.55 } (fractional line-height)'
		]);
		expect(
			forbiddenHarnessMeasures(
				'.harness-cell__body { line-height: 1.55; letter-spacing: 0.005em; }'
			)
		).toEqual([]);
		expect(
			forbiddenHarnessMeasures(
				'.cell { box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent); }'
			)
		).toEqual([]);

		const cssFiles = readdirSync(harnessDir).filter((name) => name.endsWith('.css'));
		expect(cssFiles.sort()).toEqual(['forced-hover.css', 'grid.css', 'page.css']);
		const issues = cssFiles.flatMap((name) => {
			const css = readFileSync(resolve(harnessDir, name), 'utf8');
			return forbiddenHarnessMeasures(css).map((issue) => `${name}: ${issue}`);
		});
		expect(issues, issues.join('\n')).toEqual([]);
	});

	it('detects a fractional getBoundingClientRect', () => {
		expect(rectHasFraction({ x: 24, y: 80, width: 264, height: 128 })).toBe(false);
		expect(fractionalRectKeys({ x: 24, y: 80, width: 264, height: 128 })).toEqual([]);
		expect(rectHasFraction({ x: 24.4, y: 80, width: 264, height: 128 })).toBe(true);
		expect(fractionalRectKeys({ x: 24, y: 80.2, width: 264.5, height: 128 })).toEqual([
			'y',
			'width'
		]);
	});

	it('reports overflow on left and top as well as right and bottom', () => {
		const cell = { left: 10, top: 20, right: 274, bottom: 148 };
		expect(overflowSides(cell, cell)).toEqual([]);
		expect(overflowSides(cell, { left: 8, top: 20, right: 274, bottom: 148 })).toEqual(['left']);
		expect(overflowSides(cell, { left: 10, top: 18, right: 274, bottom: 148 })).toEqual(['top']);
		expect(overflowSides(cell, { left: 10, top: 20, right: 276, bottom: 148 })).toEqual(['right']);
		expect(overflowSides(cell, { left: 10, top: 20, right: 274, bottom: 150 })).toEqual(['bottom']);
		expect(overflowSides(cell, { left: 8, top: 18, right: 276, bottom: 150 })).toEqual([
			'left',
			'top',
			'right',
			'bottom'
		]);
		expect(overflowSides(cell, { left: 9.5, top: 20, right: 274, bottom: 148 })).toEqual([]);
	});

	it('unions descendant boxes', () => {
		expect(unionSides([])).toBeNull();
		expect(
			unionSides([
				{ left: 10, top: 20, right: 40, bottom: 50 },
				{ left: 8, top: 22, right: 42, bottom: 48 }
			])
		).toEqual({ left: 8, top: 20, right: 42, bottom: 50 });
	});

	it('e2e fails when a cell rect has a fraction or overflows left/top', () => {
		expect(spec).toContain('every cell box is integer px');
		expect(spec).toContain('rectHasFraction');
		expect(spec).toContain('overflowSides');
		expect(spec).toContain('overflowLeft');
		expect(spec).toContain('overflowTop');
		expect(spec).not.toContain('data-harness-snap-corrections');
		expect(spec).not.toContain('data-harness-snapped');
		expect(spec).not.toContain('snapElementToIntegerRect');
	});
});
