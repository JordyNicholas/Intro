import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { declarationsForSelector } from '$lib/harness/css-rules';
import {
	APP_COLOR_ALIASES,
	DARK_BACKDROP,
	INTRO_CAUTION_ALIASES,
	LIGHT_BACKDROP,
	M3_PRIMARY_NOT,
	M3_SEED,
	M3_TYPE_SCALE,
	PAPER_BACKDROP,
	PAPER_COLOR_ALIASES,
	typeScaleVar,
	UI_FONT_STACK
} from './app-token-map';

const root = resolve(import.meta.dirname, '../../..');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');
const layout = readFileSync(resolve(root, 'src/routes/+layout.svelte'), 'utf8');
const setup = readFileSync(resolve(root, 'src/lib/testing/vitest-setup-client.ts'), 'utf8');
const uno = readFileSync(resolve(root, 'uno.config.ts'), 'utf8');
const pkg = readFileSync(resolve(root, 'package.json'), 'utf8');

describe('U-F2-2 token mapping', () => {
	it('imports generated tokens and Roboto Flex; drops Newsreader', () => {
		expect(layout).toContain("import '$lib/theme/m3-tokens.generated.css'");
		expect(layout).toContain("import '@fontsource-variable/roboto-flex'");
		expect(setup).toContain("import '$lib/theme/m3-tokens.generated.css'");
		expect(setup).toContain("import 'virtual:uno.css'");
		expect(layout).not.toContain('newsreader');
		expect(pkg).toContain('@fontsource-variable/roboto-flex');
		expect(pkg).not.toContain('@fontsource-variable/newsreader');
		expect(appCss).not.toContain('Newsreader');
		expect(appCss).toContain(UI_FONT_STACK);
		expect(appCss).toContain(M3_SEED);
	});

	it('maps :root aliases to md-sys / intro-caution (same vars in dark)', () => {
		const light = declarationsForSelector(appCss, ':root');
		const dark = declarationsForSelector(appCss, ":root[data-theme='dark']");
		for (const [prop, value] of Object.entries({
			...INTRO_CAUTION_ALIASES,
			...APP_COLOR_ALIASES
		})) {
			expect(light[prop], prop).toBe(value);
			expect(dark[prop] ?? light[prop], `dark ${prop}`).toBe(value);
		}
		expect(light['--backdrop']).toBe(LIGHT_BACKDROP);
		expect(dark['--backdrop']).toBe(DARK_BACKDROP);
		expect(light['--font-sans']).toBe(UI_FONT_STACK);
		expect(light['--font-serif']).toBe('var(--font-sans)');
		expect(light['--font-display']).toBe('var(--font-sans)');
		expect(appCss).not.toMatch(new RegExp(M3_PRIMARY_NOT, 'i'));
	});

	it('keeps .paper-sheet on intro-paper tokens (hex stay in the generated file)', () => {
		const paper = declarationsForSelector(appCss, '.paper-sheet');
		for (const [prop, value] of Object.entries(PAPER_COLOR_ALIASES)) {
			expect(paper[prop], prop).toBe(value);
		}
		expect(paper['--backdrop']).toBe(PAPER_BACKDROP);
		expect(paper['font-family']).toContain('Times New Roman');
	});

	it('declares the 15 M3 type roles and applies body-large / headlines', () => {
		const rootDecls = declarationsForSelector(appCss, ':root');
		for (const role of Object.keys(M3_TYPE_SCALE) as (keyof typeof M3_TYPE_SCALE)[]) {
			const spec = M3_TYPE_SCALE[role];
			expect(rootDecls[typeScaleVar(role, 'size')], role).toBe(spec.size);
			expect(rootDecls[typeScaleVar(role, 'line-height')], role).toBe(spec.lineHeight);
			expect(rootDecls[typeScaleVar(role, 'tracking')], role).toBe(spec.tracking);
			expect(rootDecls[typeScaleVar(role, 'weight')], role).toBe(spec.weight);
		}
		const body = declarationsForSelector(appCss, 'body');
		expect(body['font-family']).toBe('var(--font-sans)');
		expect(body['font-size']).toBe('var(--md-sys-typescale-body-large-size)');
		expect(body['line-height']).toBe('var(--md-sys-typescale-body-large-line-height)');
		expect(body['letter-spacing']).toBe('var(--md-sys-typescale-body-large-tracking)');
		expect(uno).toContain("sans: 'var(--font-sans)'");
		expect(uno).not.toContain("sans: 'var(--font-serif)'");
	});

	it('seed primary is steel, not default purple (hard rule 1)', () => {
		const generated = readFileSync(resolve(root, 'src/lib/theme/m3-tokens.generated.css'), 'utf8');
		expect(generated).toContain('--md-sys-color-primary: #276389');
		expect(generated).toContain('--md-sys-color-primary: #96cdf8');
		expect(generated.toLowerCase()).not.toContain(M3_PRIMARY_NOT);
	});
});
