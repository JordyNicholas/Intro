import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HARNESS_THEME_PROPS, harnessThemeStyle, harnessThemeVars } from './theme-tokens';

const root = resolve(import.meta.dirname, '../../..');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');
const grid = readFileSync(resolve(root, 'src/lib/harness/HarnessGrid.svelte'), 'utf8');

describe('harness theme tokens', () => {
	it('derives light from :root and dark from :root[data-theme=dark]', () => {
		const light = harnessThemeVars(appCss, 'light');
		const dark = harnessThemeVars(appCss, 'dark');
		expect(light['--canvas']).toBe('var(--md-sys-color-surface)');
		expect(light['--ink']).toBe('var(--md-sys-color-on-surface)');
		expect(light['color-scheme']).toBe('light');
		expect(dark['--canvas']).toBe('var(--md-sys-color-surface)');
		expect(dark['--backdrop']).not.toBe(light['--backdrop']);
		expect(dark['color-scheme']).toBe('dark');
		expect(Object.keys(light)).toEqual([...HARNESS_THEME_PROPS]);
		expect(Object.keys(dark)).toEqual([...HARNESS_THEME_PROPS]);
	});

	it('paper-sheet uses intro-paper aliases; light/dark share md-sys vars', () => {
		expect(harnessThemeStyle(appCss, 'light')).toContain('--canvas: var(--md-sys-color-surface)');
		expect(harnessThemeStyle(appCss, 'paper-sheet')).toContain(
			'--canvas: var(--intro-paper-canvas)'
		);
		expect(harnessThemeStyle(appCss, 'dark')).toContain('--canvas: var(--md-sys-color-surface)');
	});

	it('grid applies derived tokens and does not copy hex ramps', () => {
		expect(grid).toContain('harnessThemeStyle(appCss, cell.theme)');
		expect(grid).not.toContain('#12161c');
		expect(grid).not.toContain('#f3efe6');
	});
});
