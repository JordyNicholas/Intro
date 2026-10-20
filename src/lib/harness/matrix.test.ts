import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	HARNESS_COMPONENTS,
	HARNESS_DATA_ATTRS,
	HARNESS_STATES,
	HARNESS_CELL_COUNT,
	HARNESS_THEMES,
	harnessCellChromeClass,
	harnessCellId,
	harnessCellSpansRow,
	harnessCells
} from './matrix';

const root = resolve(import.meta.dirname, '../../..');

const UF07A_COMPONENTS = [
	'theme-toggle',
	'studio-lang-toggle',
	'studio-nav',
	'brand-mark',
	'brand-lockup',
	'busy-bar',
	'notice-region',
	'template-preview'
] as const;

describe('harness matrix (U-F0-7b)', () => {
	it('covers the U-F0-7a example and the simple components that PR read', () => {
		const ids = HARNESS_COMPONENTS.map((spec) => spec.id);
		for (const id of UF07A_COMPONENTS) {
			expect(ids, id).toContain(id);
		}
		expect(HARNESS_THEMES).toEqual(['light', 'dark', 'paper-sheet']);
	});

	it('lists only applicable states and existing component files', () => {
		for (const spec of HARNESS_COMPONENTS) {
			expect(spec.states.length).toBeGreaterThan(0);
			for (const state of spec.states) {
				expect(HARNESS_STATES).toContain(state);
			}
			expect(existsSync(join(root, spec.file)), spec.file).toBe(true);
		}
	});

	it('expands every component × state × theme with stable ids', () => {
		const cells = harnessCells();
		const expected = HARNESS_COMPONENTS.reduce(
			(sum, spec) => sum + spec.states.length * HARNESS_THEMES.length,
			0
		);
		expect(cells).toHaveLength(expected);
		expect(cells).toHaveLength(HARNESS_CELL_COUNT);
		expect(new Set(cells.map((cell) => cell.id)).size).toBe(cells.length);
		for (const cell of cells) {
			expect(cell.id).toBe(harnessCellId(cell.component, cell.state, cell.theme));
		}
	});

	it('grid markup uses the stable data-attributes for every cell', () => {
		const grid = readFileSync(join(root, 'src/lib/harness/HarnessGrid.svelte'), 'utf8');
		expect(grid).toContain(`data-harness-cell={cell.id}`);
		expect(grid).toContain('data-harness-component={cell.component}');
		expect(grid).toContain('data-harness-state={cell.state}');
		expect(grid).toContain('data-harness-theme={cell.theme}');
		expect(HARNESS_DATA_ATTRS).toEqual({
			cell: 'data-harness-cell',
			component: 'data-harness-component',
			state: 'data-harness-state',
			theme: 'data-harness-theme'
		});
	});

	it('specimen switch includes every registered component id', () => {
		const specimen = readFileSync(join(root, 'src/lib/harness/HarnessSpecimen.svelte'), 'utf8');
		for (const spec of HARNESS_COMPONENTS) {
			expect(specimen, spec.id).toContain(`component === '${spec.id}'`);
		}
		expect(specimen).toContain('previewPreference="light"');
	});

	it('spans StudioNav, default TemplatePicker, and open SampleCvDialog', () => {
		const spanned = harnessCells().filter(harnessCellSpansRow);
		expect(spanned).toHaveLength(15);
		expect(
			spanned.every((cell) => cell.component === 'studio-nav' || cell.state === 'default')
		).toBe(true);
		expect(
			spanned.filter((cell) => cell.component === 'studio-nav').map((cell) => cell.id)
		).toHaveLength(9);
		expect(
			spanned.filter((cell) => cell.component === 'template-picker').map((cell) => cell.id)
		).toEqual([
			'template-picker--default--light',
			'template-picker--default--dark',
			'template-picker--default--paper-sheet'
		]);
		expect(
			spanned.filter((cell) => cell.component === 'sample-cv-dialog').map((cell) => cell.id)
		).toEqual([
			'sample-cv-dialog--default--light',
			'sample-cv-dialog--default--dark',
			'sample-cv-dialog--default--paper-sheet'
		]);
		const grid = readFileSync(join(root, 'src/lib/harness/HarnessGrid.svelte'), 'utf8');
		const gridCss = readFileSync(join(root, 'src/lib/harness/grid.css'), 'utf8');
		expect(grid).toContain('harness-cell--span');
		expect(grid).toContain('harnessCellChromeClass(cell)');
		expect(gridCss).toContain('grid-column: 1 / -1');
		expect(gridCss).not.toMatch(/\[data-harness-(?:state|component)/);
		expect(harnessCellChromeClass({ component: 'sample-cv-dialog', state: 'default' })).toBe(
			'harness-cell--h-dialog'
		);
		expect(harnessCellChromeClass({ component: 'sample-cv-dialog', state: 'empty' })).toBe('');
		expect(grid).toContain('id="harness-{cell.id}"');
	});

	it('omits field-input hover (no real :hover)', () => {
		const field = HARNESS_COMPONENTS.find((spec) => spec.id === 'field-input');
		expect(field?.states).not.toContain('hover');
		expect(HARNESS_COMPONENTS.find((spec) => spec.id === 'studio-lang-toggle')?.states).toContain(
			'hover'
		);
	});
});
