import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGenerator } from 'unocss';
import { describe, expect, it } from 'vitest';
import config from '../../../uno.config';

const root = resolve(import.meta.dirname, '../../..');
const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');
const unoSource = readFileSync(resolve(root, 'uno.config.ts'), 'utf8');

const lightHex = {
	'--canvas': '#f3efe6',
	'--canvas-muted': '#e8e2d6',
	'--surface': '#faf7f1',
	'--ink': '#1a2330',
	'--ink-muted': '#5a6574',
	'--accent': '#1e4d6b',
	'--accent-soft': '#c5d7e4',
	'--rule': '#cfc6b6',
	'--danger': '#8b2e2e',
	'--caution': '#6e4b2a',
	'--on-accent': '#f3efe6',
	'--danger-wash': '#f0e5df',
	'--caution-wash': '#e9e2d9',
	'--ok-wash': '#e0e3e1'
} as const;

const darkHex = {
	'--canvas': '#12161c',
	'--canvas-muted': '#1a2028',
	'--surface': '#1c232c',
	'--ink': '#e8e4dc',
	'--ink-muted': '#9aa3b0',
	'--accent': '#7eb0cc',
	'--accent-soft': '#2a4558',
	'--rule': '#3a424e',
	'--danger': '#d07070',
	'--caution': '#d2b48c',
	'--on-accent': '#12161c',
	'--danger-wash': '#352e36',
	'--caution-wash': '#393a3b',
	'--ok-wash': '#2a3742'
} as const;

function block(css: string, start: string, end: string): string {
	const from = css.indexOf(start);
	const to = css.indexOf(end, from + start.length);
	return css.slice(from, to);
}

function tokens(css: string): Record<string, string> {
	const found: Record<string, string> = {};
	for (const match of css.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})(?![0-9a-fA-F])/g)) {
		found[match[1]] = match[2];
	}
	return found;
}

describe('shared control tokens', () => {
	it('keeps light, dark, and paper hex values', () => {
		expect(tokens(block(appCss, ':root {', ':root[data-theme'))).toEqual(lightHex);
		expect(tokens(block(appCss, ":root[data-theme='dark']", '.paper-sheet'))).toEqual(darkHex);
		expect(tokens(block(appCss, '.paper-sheet {', '*,'))).toEqual(lightHex);
	});

	it('names each mapped token as a role', () => {
		const roles = [
			'Page background. Stays the desk, not a new surface ramp.',
			'Surface for the header, fields, and work areas.',
			'On-surface.',
			'On-surface variant.',
			'Primary. The one high-emphasis action.',
			'On-primary.',
			'Error. Text and icons on the surface. No error-container fill.',
			'Warm ink for a caution. Not a traffic-light amber.',
			'Outline variant: decorative dividers, and only where something else already carries the meaning.',
			'A wash. Not a focus ring and not the only edge of a control.'
		];
		for (const role of roles) {
			expect(appCss).toContain(role);
		}
		expect(appCss).not.toContain('prefers-color-scheme');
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
		const { css } = await uno.generate(names.join(' ') + ' hover:bg-ink');
		for (const name of names) {
			expect(css).toContain(`.${name}{min-height:48px;min-width:48px;`);
			expect(css).toContain(
				`.${name}:focus-visible{outline-width:2px;outline-color:var(--accent);outline-offset:2px;outline-style:solid;}`
			);
		}
		expect(css).toContain('.btn-primary{min-height:48px;min-width:48px;');
		expect(css).toContain('background-color:var(--accent)');
		expect(css).not.toContain('.btn-primary:hover');
		expect(unoSource).not.toContain('hover:bg-ink');
		expect(unoSource).not.toContain('outline-none');
		expect(unoSource).not.toContain('ring-accent-soft');
		expect(css).toContain('.chip-btn{min-height:48px;min-width:48px;');
		expect(css).toContain('border-color:var(--accent)');
		expect(unoSource).not.toContain('border-rule');
	});
});

describe('shared control state layer', () => {
	it('fades one content-color overlay and leaves disabled controls quiet', () => {
		expect(appCss).toContain('opacity: 0.08;');
		expect(appCss).toContain('opacity: 0.1;');
		expect(appCss).toContain('background: currentColor;');
		expect(appCss).toContain('.btn-primary:hover:not(:disabled)::after');
		expect(appCss).toContain('.btn-primary:focus-visible:not(:disabled)::after');
		expect(appCss).toContain('.btn-primary:active:not(:disabled)::after');
		expect(appCss).toContain('transition-duration: 0s;');
		expect(appCss).not.toContain('translateY(1px)');
		expect(appCss).toContain('outline: 2px solid var(--accent);');
		expect(appCss).toContain('min-height: 48px;');
		expect(appCss).toContain('min-width: 48px;');
	});
});
