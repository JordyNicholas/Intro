import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGenerator } from 'unocss';
import { describe, expect, it } from 'vitest';
import config from '../../../uno.config';
import { APP_COLOR_ALIASES, PAPER_COLOR_ALIASES } from '$lib/theme/app-token-map';
import { declarationsForSelector } from '$lib/harness/css-rules';

const root = resolve(import.meta.dirname, '../../..');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');
const unoSource = readFileSync(resolve(root, 'uno.config.ts'), 'utf8');

describe('shared control tokens', () => {
	it('aliases light/dark to M3 and paper-sheet to intro-paper', () => {
		const light = declarationsForSelector(appCss, ':root');
		for (const [prop, value] of Object.entries(APP_COLOR_ALIASES)) {
			expect(light[prop], prop).toBe(value);
		}
		const paper = declarationsForSelector(appCss, '.paper-sheet');
		for (const [prop, value] of Object.entries(PAPER_COLOR_ALIASES)) {
			expect(paper[prop], prop).toBe(value);
		}
		expect(appCss).not.toContain('prefers-color-scheme');
		expect(APP_COLOR_ALIASES['--rule']).toBe('var(--md-sys-color-outline)');
	});
});

describe('shared control shortcuts', () => {
	const names = [
		'btn-primary',
		'btn-secondary',
		'btn-outline',
		'chip-btn',
		'chip-btn-active'
	] as const;

	it('uses a 48px target, the accent ring, and no primary fill swap', async () => {
		const uno = await createGenerator(config);
		const { css } = await uno.generate(names.join(' ') + ' field-input hover:bg-ink');
		for (const name of names) {
			expect(css).toContain(`.${name}`);
			expect(css).toContain('min-height:48px');
			expect(css).toContain('min-width:48px');
			expect(css).toContain(
				`.${name}:focus-visible{outline-width:2px;outline-color:var(--accent);outline-offset:2px;outline-style:solid;}`
			);
		}
		expect(css).toContain('background-color:var(--accent)');
		expect(css).not.toContain('.btn-primary:hover');
		expect(unoSource).not.toContain('hover:bg-ink');
		expect(unoSource).not.toContain('outline-none');
		expect(unoSource).not.toContain('ring-accent-soft');
		expect(css).toContain('border-color:var(--accent)');
		expect(unoSource).not.toContain('border-rule');
		expect(unoSource).not.toContain('border-b-ink');
		expect(unoSource).not.toContain("'btn-tonal':");
		expect(unoSource).toContain('rounded-full');
		expect(css).toContain('border-radius:var(--md-sys-shape-corner-full)');
		expect(css).toContain('border-radius:var(--md-sys-shape-corner-extra-small)');
	});
});

describe('shared control state layer', () => {
	it('fades one content-color overlay and leaves disabled controls quiet', () => {
		expect(appCss).toContain('--md-sys-state-hover-state-layer-opacity: 0.08;');
		expect(appCss).toContain('--md-sys-state-focus-state-layer-opacity: 0.1;');
		expect(appCss).toContain('--md-sys-state-pressed-state-layer-opacity: 0.1;');
		expect(appCss).toContain('--md-sys-state-dragged-state-layer-opacity: 0.16;');
		expect(appCss).toContain('background: currentColor;');
		expect(appCss).toContain('.btn-primary:hover:not(:disabled)::before');
		expect(appCss).toContain('.btn-primary:focus-visible:not(:disabled)::before');
		expect(appCss).toContain('.btn-primary:active:not(:disabled)::before');
		expect(appCss).toContain('.btn-primary:disabled::before');
		expect(appCss).toContain('.studio-nav__link:hover::before');
		expect(appCss).not.toContain('.m3-stepper__item:hover::before');
		expect(appCss).not.toContain('.wizard-steps__item:hover::before');
		expect(appCss).toContain('.list-row:hover::before');
		expect(appCss).toContain("main[tabindex='-1']:focus");
		expect(appCss).toContain("main[tabindex='-1']:focus-visible");
		expect(appCss).toContain('transition-duration: 0s;');
		expect(appCss).not.toContain('translateY(1px)');
		expect(appCss).toContain('outline: 2px solid var(--accent);');
		expect(appCss).toContain('min-height: 48px;');
		expect(appCss).toContain('min-width: 48px;');
	});
});
