import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const script = resolve(root, 'scripts/gen-m3-tokens.mjs');
const generatedPath = resolve(root, 'src/lib/theme/m3-tokens.generated.css');

const COLOR_ROLES = [
	'primary',
	'on-primary',
	'primary-container',
	'on-primary-container',
	'primary-fixed',
	'primary-fixed-dim',
	'on-primary-fixed',
	'on-primary-fixed-variant',
	'secondary',
	'on-secondary',
	'secondary-container',
	'on-secondary-container',
	'secondary-fixed',
	'secondary-fixed-dim',
	'on-secondary-fixed',
	'on-secondary-fixed-variant',
	'tertiary',
	'on-tertiary',
	'tertiary-container',
	'on-tertiary-container',
	'tertiary-fixed',
	'tertiary-fixed-dim',
	'on-tertiary-fixed',
	'on-tertiary-fixed-variant',
	'error',
	'on-error',
	'error-container',
	'on-error-container',
	'background',
	'on-background',
	'surface',
	'on-surface',
	'surface-variant',
	'on-surface-variant',
	'surface-dim',
	'surface-bright',
	'surface-container-lowest',
	'surface-container-low',
	'surface-container',
	'surface-container-high',
	'surface-container-highest',
	'surface-tint',
	'outline',
	'outline-variant',
	'inverse-surface',
	'inverse-on-surface',
	'inverse-primary',
	'shadow',
	'scrim'
] as const;

const TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
	['on-primary', 'primary'],
	['on-primary-container', 'primary-container'],
	['on-primary-fixed', 'primary-fixed'],
	['on-primary-fixed-variant', 'primary-fixed'],
	['on-secondary', 'secondary'],
	['on-secondary-container', 'secondary-container'],
	['on-secondary-fixed', 'secondary-fixed'],
	['on-secondary-fixed-variant', 'secondary-fixed'],
	['on-tertiary', 'tertiary'],
	['on-tertiary-container', 'tertiary-container'],
	['on-tertiary-fixed', 'tertiary-fixed'],
	['on-tertiary-fixed-variant', 'tertiary-fixed'],
	['on-error', 'error'],
	['on-error-container', 'error-container'],
	['on-surface', 'surface'],
	['on-background', 'background'],
	['on-surface-variant', 'surface-variant'],
	['on-surface-variant', 'surface'],
	['on-surface-variant', 'surface-container'],
	['error', 'surface'],
	['inverse-on-surface', 'inverse-surface']
];

const OUTLINE_FOCUS_PAIRS: ReadonlyArray<readonly [string, string]> = [
	['outline', 'surface'],
	['outline', 'surface-container-lowest'],
	['outline', 'surface-container-low'],
	['outline', 'surface-container'],
	['outline', 'surface-container-high'],
	['outline', 'surface-container-highest'],
	['outline', 'surface-variant'],
	['primary', 'surface'],
	['inverse-primary', 'inverse-surface']
];

/**
 * outline-variant: só divisores. Borda funcional (input, botão, chip, foco) usa outline.
 * WCAG 1.4.11. Não "corrigir" o shortfall trocando o token.
 */
const OUTLINE_VARIANT_DECORATIVE_ONLY = true;

/**
 * Pares outline/foco abaixo de 3:1 por desenho do SchemeTonalSpot.
 * Esquema M3 padrão não é alterado. Qualquer outro par abaixo do piso falha o teste.
 */
const OUTLINE_FOCUS_EXCEPTIONS: ReadonlyArray<{
	theme: 'light' | 'dark';
	fg: string;
	bg: string;
	expected: number;
	restriction: string;
}> = [
	{
		theme: 'dark',
		fg: 'outline',
		bg: 'surface-variant',
		expected: 2.956,
		restriction: 'Não usar outline como borda funcional sobre surface-variant no escuro'
	}
];

const PAPER_HEX_FROM_SHEET = {
	canvas: '--intro-paper-canvas',
	'canvas-muted': '--intro-paper-canvas-muted',
	surface: '--intro-paper-surface',
	ink: '--intro-paper-ink',
	'ink-muted': '--intro-paper-ink-muted',
	accent: '--intro-paper-accent',
	'accent-soft': '--intro-paper-accent-soft',
	rule: '--intro-paper-rule',
	danger: '--intro-paper-danger',
	caution: '--intro-paper-caution',
	'on-accent': '--intro-paper-on-accent'
} as const;

function generateCss(): string {
	const result = spawnSync('bun', [script, '--stdout'], {
		encoding: 'utf8',
		cwd: root,
		env: process.env
	});
	expect(result.status, result.stderr || 'gen-m3-tokens.mjs falhou').toBe(0);
	return result.stdout;
}

function braceBlockAfter(css: string, marker: string): string {
	const at = css.indexOf(marker);
	expect(at, `bloco não encontrado: ${marker}`).toBeGreaterThanOrEqual(0);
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

function mdTokens(block: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const match of block.matchAll(/--md-sys-color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
		out[match[1]] = match[2].toLowerCase();
	}
	return out;
}

function paperDeclarations(css: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const match of css.matchAll(/(--intro-paper-[a-z-]+):\s*([^;]+);/g)) {
		out[match[1]] = match[2].replace(/\s+/g, ' ').trim();
	}
	return out;
}

function paperSheetHex(appCss: string): Record<string, string> {
	const block = braceBlockAfter(appCss, '.paper-sheet {');
	const out: Record<string, string> = {};
	for (const match of block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
		out[match[1]] = match[2].toLowerCase();
	}
	return out;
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

function themes(css: string): { light: Record<string, string>; dark: Record<string, string> } {
	return {
		light: mdTokens(braceBlockAfter(css, "[data-theme='light']")),
		dark: mdTokens(braceBlockAfter(css, "[data-theme='dark']"))
	};
}

describe('gerador M3', () => {
	it('é determinístico: duas execuções produzem a mesma saída', () => {
		expect(generateCss()).toBe(generateCss());
	});

	it('o arquivo gerado commitado bate com a saída do script', () => {
		const committed = readFileSync(generatedPath, 'utf8');
		expect(committed).toContain('gerado, não editar');
		const generated = generateCss();
		expect(
			committed === generated,
			'CSS gerado desatualizado. Rode `bun run gen:m3-tokens` e commite src/lib/theme/m3-tokens.generated.css.'
		).toBe(true);
	});
});

describe('papéis M3', () => {
	const { light, dark } = themes(readFileSync(generatedPath, 'utf8'));

	it('expõe todos os papéis esperados no claro e no escuro', () => {
		for (const [label, tokens] of [
			['light', light],
			['dark', dark]
		] as const) {
			expect(Object.keys(tokens).sort(), label).toEqual([...COLOR_ROLES].sort());
		}
	});

	it('mantém os hex paper iguais aos de .paper-sheet (fora do esquema dinâmico)', () => {
		const css = readFileSync(generatedPath, 'utf8');
		const paper = paperDeclarations(css);
		const sheet = paperSheetHex(readFileSync(resolve(root, 'src/app.css'), 'utf8'));
		for (const [sheetName, paperName] of Object.entries(PAPER_HEX_FROM_SHEET)) {
			expect(paper[paperName], paperName).toBe(sheet[sheetName]);
		}
		expect(paper['--intro-paper-danger-wash']).toContain('9%');
		expect(paper['--intro-paper-caution-wash']).toContain('12%');
		expect(paper['--intro-paper-ok-wash']).toContain('12%');
	});
});

describe('contraste M3', () => {
	const { light, dark } = themes(readFileSync(generatedPath, 'utf8'));

	it('texto on-X/X dos papéis principais ≥ 4,5:1 nos dois temas', () => {
		const failures: string[] = [];
		for (const [label, tokens] of [
			['light', light],
			['dark', dark]
		] as const) {
			for (const [fg, bg] of TEXT_PAIRS) {
				const ratio = contrastRatio(tokens[fg], tokens[bg]);
				if (ratio < 4.5) {
					failures.push(
						`${label} ${fg}/${bg} ${ratio.toFixed(3)} (${tokens[fg]} on ${tokens[bg]})`
					);
				}
			}
		}
		expect(failures).toEqual([]);
	});

	it('outline e foco ≥ 3:1 contra superfície e containers, salvo exceções listadas', () => {
		const css = readFileSync(generatedPath, 'utf8');
		const failures: string[] = [];
		for (const exception of OUTLINE_FOCUS_EXCEPTIONS) {
			expect(
				OUTLINE_FOCUS_PAIRS.some(([fg, bg]) => fg === exception.fg && bg === exception.bg)
			).toBe(true);
			expect(css).toContain(exception.restriction);
		}
		for (const [label, tokens] of [
			['light', light],
			['dark', dark]
		] as const) {
			for (const [fg, bg] of OUTLINE_FOCUS_PAIRS) {
				const ratio = contrastRatio(tokens[fg], tokens[bg]);
				const exception = OUTLINE_FOCUS_EXCEPTIONS.find(
					(item) => item.theme === label && item.fg === fg && item.bg === bg
				);
				if (exception) {
					expect(ratio, `${label} ${fg}/${bg}`).toBeCloseTo(exception.expected, 3);
					expect(ratio, `${label} ${fg}/${bg}`).toBeLessThan(3);
					continue;
				}
				if (ratio < 3) {
					failures.push(
						`${label} ${fg}/${bg} ${ratio.toFixed(3)} (${tokens[fg]} on ${tokens[bg]})`
					);
				}
			}
		}
		expect(failures).toEqual([]);
	});

	it('outline-variant: shortfall esperado; só decorativo (WCAG 1.4.11)', () => {
		expect(OUTLINE_VARIANT_DECORATIVE_ONLY).toBe(true);
		const css = readFileSync(generatedPath, 'utf8');
		expect(css).toContain('SOMENTE DECORATIVO');
		expect(css).toContain('WCAG 1.4.11');
		expect(css).toContain('OUTLINE_VARIANT_DECORATIVE_ONLY = true');
		expect(css).toContain('input, botão, chip, foco');
		const lightRatio = contrastRatio(light['outline-variant'], light.surface);
		const darkRatio = contrastRatio(dark['outline-variant'], dark.surface);
		expect(light['outline-variant']).toBe('#c1c7ce');
		expect(light.surface).toBe('#f7f9ff');
		expect(dark['outline-variant']).toBe('#41474d');
		expect(dark.surface).toBe('#101417');
		expect(lightRatio).toBeCloseTo(1.618, 3);
		expect(darkRatio).toBeCloseTo(1.969, 3);
		expect(lightRatio).toBeLessThan(3);
		expect(darkRatio).toBeLessThan(3);
	});
});
