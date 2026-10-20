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
		expect(light['--canvas']).toBe('#f3efe6');
		expect(light['--ink']).toBe('#1a2330');
		expect(light['color-scheme']).toBe('light');
		expect(dark['--canvas']).toBe('#12161c');
		expect(dark['--ink']).toBe('#e8e4dc');
		expect(dark['--accent']).toBe('#7eb0cc');
		expect(dark['color-scheme']).toBe('dark');
		expect(Object.keys(light)).toEqual([...HARNESS_THEME_PROPS]);
		expect(Object.keys(dark)).toEqual([...HARNESS_THEME_PROPS]);
	});

	it('light and dark stay independent of each other', () => {
		const light = harnessThemeVars(appCss, 'light');
		const dark = harnessThemeVars(appCss, 'dark');
		expect(light['--canvas']).not.toBe(dark['--canvas']);
		expect(harnessThemeStyle(appCss, 'light')).toContain('--canvas: #f3efe6');
		expect(harnessThemeStyle(appCss, 'paper-sheet')).toContain('--canvas: #f3efe6');
		expect(harnessThemeStyle(appCss, 'dark')).toContain('--canvas: #12161c');
	});

	it('grid applies derived tokens and does not copy hex ramps', () => {
		expect(grid).toContain('harnessThemeStyle(appCss, cell.theme)');
		expect(grid).not.toContain('#12161c');
		expect(grid).not.toContain('#f3efe6');
	});
});
