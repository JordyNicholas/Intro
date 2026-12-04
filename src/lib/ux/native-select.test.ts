import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXT_CONTRAST_FLOOR } from '$lib/theme/m3-contrast-pairs';
import { declarationsForSelector } from '$lib/harness/css-rules';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

function relativeLuminance(hex: string): number {
	const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
	const linear = rgb.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
	);
	return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(a: string, b: string): number {
	const left = relativeLuminance(a);
	const right = relativeLuminance(b);
	const [hi, lo] = left > right ? [left, right] : [right, left];
	return (hi + 0.05) / (lo + 0.05);
}

function mdTokens(block: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const match of block.matchAll(/--md-sys-color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
		out[match[1]] = match[2].toLowerCase();
	}
	return out;
}

function braceBlockAfter(css: string, marker: string): string {
	const at = css.indexOf(marker);
	expect(at).toBeGreaterThanOrEqual(0);
	const open = css.indexOf('{', at);
	let depth = 0;
	for (let i = open; i < css.length; i++) {
		if (css[i] === '{') depth += 1;
		else if (css[i] === '}') {
			depth -= 1;
			if (depth === 0) return css.slice(open + 1, i);
		}
	}
	throw new Error(`bloco sem fechamento após ${marker}`);
}

describe('native select theme', () => {
	const appCss = read('src/app.css');
	const generated = read('src/lib/theme/m3-tokens.generated.css');

	it('advertises both schemes on :root and pins light/dark on data-theme', () => {
		const rootDecls = declarationsForSelector(appCss, ':root');
		const light = declarationsForSelector(appCss, ":root[data-theme='light']");
		const dark = declarationsForSelector(appCss, ":root[data-theme='dark']");
		expect(rootDecls['color-scheme']).toBe('light dark');
		expect(light['color-scheme']).toBe('light');
		expect(dark['color-scheme']).toBe('dark');
	});

	it('paints select and option with surface-container / on-surface', () => {
		expect(appCss).toContain('select,\nselect.field-input,\noption {');
		const decls = declarationsForSelector(appCss, 'select');
		expect(declarationsForSelector(appCss, 'option')).toEqual(decls);
		expect(decls['color-scheme']).toBe('inherit');
		expect(decls.color).toBe('var(--md-sys-color-on-surface)');
		expect(decls['background-color']).toBe('var(--md-sys-color-surface-container)');
	});

	it('keeps option text ≥ 4.5:1 on surface-container in both themes', () => {
		const light = mdTokens(braceBlockAfter(generated, "[data-theme='light']"));
		const dark = mdTokens(braceBlockAfter(generated, "[data-theme='dark']"));
		for (const [name, tokens] of [
			['light', light],
			['dark', dark]
		] as const) {
			const ratio = contrastRatio(tokens['on-surface'], tokens['surface-container']);
			expect(ratio, name).toBeGreaterThanOrEqual(TEXT_CONTRAST_FLOOR);
		}
	});

	it('covers every native select and pills the setup AI actions', () => {
		const setup = read('src/routes/setup/ai/+page.svelte');
		const selects = [...setup.matchAll(/<select\b[^>]*>/g)].map((match) => match[0]);
		expect(selects).toHaveLength(1);
		expect(selects[0]).toContain('class="field-input"');
		expect(setup).toContain('Refresh list');
		expect(setup).toContain('class="btn-outline text-xs"');
		expect(read('uno.config.ts')).toContain("'btn-outline':");
		expect(read('uno.config.ts')).toContain('rounded-full');

		const applications = [...read('src/routes/app/+page.svelte').matchAll(/<select\b[^>]*>/g)];
		expect(applications).toHaveLength(4);
		for (const [select] of applications) expect(select).toContain('class="field-input"');

		const svelte = [
			'src/routes/+page.svelte',
			'src/routes/app/profile/+page.svelte',
			'src/routes/app/templates/+page.svelte',
			'src/routes/app/applications/[id]/+page.svelte',
			'src/routes/app/applications/new/+page.svelte',
			'src/lib/components/ApplicationWizard.svelte'
		];
		for (const path of svelte) {
			expect(read(path)).not.toContain('<select');
		}
	});
});
