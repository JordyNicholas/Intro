import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
	HARNESS_INTEGER_HEIGHT_CSS,
	fractionalRectKeys,
	installHarnessIntegerHeightCss,
	isIntegerNumber,
	overflowSides,
	rectHasFraction,
	snapElementToIntegerRect,
	unionSides
} from './layout';

const root = resolve(import.meta.dirname, '../../..');
const grid = readFileSync(resolve(root, 'src/lib/harness/HarnessGrid.svelte'), 'utf8');
const page = readFileSync(resolve(root, 'src/routes/dev/harness/+page.svelte'), 'utf8');
const spec = readFileSync(resolve(root, 'e2e/harness-visual.spec.ts'), 'utf8');

describe('harness integer-px layout', () => {
	it('locks integer constants used by the grid and the page', () => {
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
		expect(grid).toContain('HARNESS_CELL_WIDTH_PX');
		expect(grid).toContain('snapHarnessCellRects');
		expect(grid).toContain('data-harness-snapped');
		expect(grid).toContain('data-harness-snap-corrections');
		expect(page).toContain('HARNESS_PAGE_WIDTH_PX');
		expect(page).toContain('HARNESS_PAGE_PAD_X_PX');
		expect(page).toContain('line-height: 20px');
		expect(grid).not.toContain('minmax(16rem, 1fr)');
		expect(grid).not.toMatch(/font-size:\s*[\d.]+rem/);
		expect(grid).not.toMatch(/min-height:\s*[\d.]+rem/);
		expect(grid).not.toContain('{@html}');
		expect(grid).toContain('installHarnessIntegerHeightCss');
		expect(HARNESS_INTEGER_HEIGHT_CSS).toContain('height:calc-size(auto,round(nearest,size,1px))');
		expect(page).toContain('height: 36px');
		expect(page).toContain('margin: 0');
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
		expect(spec).toContain('data-harness-snap-corrections');
		expect(spec).toContain("toBe('0')");
	});

	it('installs the integer-height CSS once', () => {
		const appended: Array<{ dataset: Record<string, string>; textContent: string }> = [];
		const style = { dataset: {} as Record<string, string>, textContent: '' };
		const doc = {
			querySelector: (sel: string) =>
				sel === 'style[data-harness-integer-height]' && appended.length > 0 ? style : null,
			createElement: () => style,
			head: { appendChild: (el: typeof style) => appended.push(el) }
		} as unknown as Document;
		installHarnessIntegerHeightCss(doc);
		installHarnessIntegerHeightCss(doc);
		expect(appended).toHaveLength(1);
		expect(style.dataset.harnessIntegerHeight).toBe('');
		expect(style.textContent).toBe(HARNESS_INTEGER_HEIGHT_CSS);
	});

	it('records a snap correction on the element when the box has a fraction', () => {
		const style: Record<string, string> = {};
		const dataset: Record<string, string | undefined> = {};
		let rect = {
			x: 24.4,
			y: 80,
			width: 264,
			height: 128,
			top: 80,
			left: 24.4,
			bottom: 208,
			right: 288.4
		};
		const el = {
			getBoundingClientRect: () => rect,
			style,
			dataset
		} as unknown as HTMLElement;
		expect(snapElementToIntegerRect(el)).toBe(true);
		expect(dataset.harnessSnapCorrected).toBe('1');
		expect(style.width).toBe('264px');
		rect = { x: 24, y: 80, width: 264, height: 128, top: 80, left: 24, bottom: 208, right: 288 };
		expect(snapElementToIntegerRect(el)).toBe(false);
		expect(dataset.harnessSnapCorrected).toBeUndefined();
	});
});
