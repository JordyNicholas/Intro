import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	HIGH_CONTRAST_LEVEL,
	OUTLINE_FOCUS_EXCEPTIONS,
	OUTLINE_FOCUS_PAIRS,
	TEXT_CONTRAST_FLOOR_HIGH,
	TEXT_PAIRS,
	textContrastFloor
} from './m3-contrast-pairs';

const root = resolve(import.meta.dirname, '../../..');
const script = resolve(root, 'scripts/gen-m3-tokens.mjs');
const generatedPath = resolve(root, 'src/lib/theme/m3-tokens.generated.css');
const contrastReportPath = resolve(root, 'docs/reference/m3-contrast.generated.md');

/** Golden (R5): troca de esquema + regenerar o CSS não passa sem atualizar estes hex. */
const GOLDEN = {
	light: {
		primary: '#276389',
		'on-primary': '#ffffff',
		surface: '#f7f9ff',
		'on-surface': '#181c20',
		outline: '#72787e',
		'outline-variant': '#c1c7ce',
		error: '#ba1a1a',
		background: '#f7f9ff'
	},
	dark: {
		primary: '#96cdf8',
		'on-primary': '#00344e',
		surface: '#101417',
		'on-surface': '#e0e3e8',
		outline: '#8b9198',
		'outline-variant': '#41474d',
		error: '#ffb4ab',
		background: '#101417'
	}
} as const;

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

/**
 * outline-variant: só divisores. Borda funcional (input, botão, chip, foco) usa outline.
 * WCAG 1.4.11. Não "corrigir" o shortfall trocando o token.
 */
const OUTLINE_VARIANT_DECORATIVE_ONLY = true;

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

function runGenerator(args: string[]) {
	return spawnSync('bun', [script, ...args], {
		encoding: 'utf8' as const,
		cwd: root,
		env: process.env
	});
}

function generateCss(): string {
	const result = runGenerator(['--stdout']);
	expect(result.status, result.stderr || 'gen-m3-tokens.mjs falhou').toBe(0);
	return result.stdout;
}

function generateContrastReport(): string {
	const result = runGenerator(['--report-stdout']);
	expect(result.status, result.stderr || 'gen-m3-tokens.mjs --report-stdout falhou').toBe(0);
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

	it('o relatório de contraste commitado bate com a saída do script', () => {
		const committed = readFileSync(contrastReportPath, 'utf8');
		expect(committed).toContain('gerado, não editar');
		const generated = generateContrastReport();
		expect(
			committed === generated,
			'Relatório de contraste desatualizado. Rode `bun run gen:m3-tokens` e commite docs/reference/m3-contrast.generated.md.'
		).toBe(true);
		for (const [fg, bg] of [...TEXT_PAIRS, ...OUTLINE_FOCUS_PAIRS]) {
			expect(committed).toContain(`\`${fg}\` / \`${bg}\``);
		}
		expect(committed).toContain('2.956');
		expect(committed).toContain('1.618');
		expect(committed).toContain('1.969');
	});

	it('aceita --contrast experimental só em stdout (não sobrescreve o artefato)', () => {
		const high = runGenerator(['--stdout', '--contrast', '0.5']);
		expect(high.status, high.stderr).toBe(0);
		expect(high.stdout).not.toBe(generateCss());
		expect(high.stdout).toContain('contraste 0.5');
		const refused = runGenerator(['--contrast', '0.5']);
		expect(refused.status).not.toBe(0);
		expect(refused.stderr).toContain('não sobrescreve o artefato commitado');
	});

	it('rejeita --contrast fora de −1…1 com erro claro', () => {
		for (const value of ['5', '-1.1', '1.01', 'abc']) {
			const result = runGenerator(['--stdout', '--contrast', value]);
			expect(result.status, result.stderr).not.toBe(0);
			expect(result.stderr).toContain('intervalo −1…1');
			expect(result.stderr).toContain(value);
		}
		const low = runGenerator(['--stdout', '--contrast', '-1']);
		expect(low.status, low.stderr).toBe(0);
		const high = runGenerator(['--stdout', '--contrast', '1']);
		expect(high.status, high.stderr).toBe(0);
	});

	it('rejeita --contrast 1abc e similares não numéricos', () => {
		for (const value of ['1abc', '1e0', '1.', '+1foo', '0x1']) {
			const result = runGenerator(['--stdout', '--contrast', value]);
			expect(result.status, result.stderr).not.toBe(0);
			expect(result.stderr).toContain('intervalo −1…1');
			expect(result.stderr).toContain(value);
			expect(result.stdout).toBe('');
		}
	});

	it('script e teste compartilham o módulo de pares (S7)', () => {
		const source = readFileSync(script, 'utf8');
		expect(source).toContain("from '../src/lib/theme/m3-contrast-pairs.ts'");
		expect(source).not.toMatch(/export const TEXT_PAIRS\s*=/);
		expect(source).toContain('lightOk && !darkOk');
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
		expect(paper['--intro-paper-danger-wash']).toBe('#f0e5df');
		expect(paper['--intro-paper-caution-wash']).toBe('#e9e2d9');
		expect(paper['--intro-paper-ok-wash']).toBe('#e0e3e1');
		expect(sheet['danger-wash']).toBe('#f0e5df');
		expect(sheet['caution-wash']).toBe('#e9e2d9');
		expect(sheet['ok-wash']).toBe('#e0e3e1');
		expect(css).not.toMatch(/--intro-paper-\w+-wash:\s*color-mix/);
	});

	it('trava hex golden dos papéis-chave nos dois temas', () => {
		for (const [label, expected] of [
			['light', GOLDEN.light],
			['dark', GOLDEN.dark]
		] as const) {
			const tokens = label === 'light' ? light : dark;
			for (const [role, hex] of Object.entries(expected)) {
				expect(tokens[role], `${label} ${role}`).toBe(hex);
			}
		}
	});

	it('marca o CSS e o relatório .md gerados como linguist-generated com eol=lf', () => {
		const attrs = readFileSync(resolve(root, '.gitattributes'), 'utf8');
		expect(attrs).toContain('src/lib/theme/m3-tokens.generated.css');
		expect(attrs).toContain('docs/reference/m3-contrast.generated.md');
		expect(attrs).toContain('linguist-generated');
		expect(attrs).toMatch(/eol=lf/);
		const cssLine = attrs.split('\n').find((line) => line.includes('m3-tokens.generated.css'));
		const mdLine = attrs.split('\n').find((line) => line.includes('m3-contrast.generated.md'));
		expect(cssLine).toMatch(/linguist-generated=true/);
		expect(cssLine).toMatch(/eol=lf/);
		expect(mdLine).toMatch(/linguist-generated=true/);
		expect(mdLine).toMatch(/eol=lf/);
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

	it('--contrast 1: pares de texto ≥ 7:1 (números visíveis se falhar)', () => {
		expect(textContrastFloor(HIGH_CONTRAST_LEVEL)).toBe(TEXT_CONTRAST_FLOOR_HIGH);
		const result = runGenerator(['--stdout', '--contrast', '1']);
		expect(result.status, result.stderr).toBe(0);
		const tokens = themes(result.stdout);
		const failures: string[] = [];
		for (const [label, map] of [
			['light', tokens.light],
			['dark', tokens.dark]
		] as const) {
			for (const [fg, bg] of TEXT_PAIRS) {
				const ratio = contrastRatio(map[fg], map[bg]);
				if (ratio < TEXT_CONTRAST_FLOOR_HIGH) {
					failures.push(
						`${label} ${fg}/${bg} ${ratio.toFixed(3)} (${map[fg]} on ${map[bg]}) < ${TEXT_CONTRAST_FLOOR_HIGH}:1`
					);
				}
			}
		}
		expect(failures, failures.join('\n')).toEqual([]);

		const report = runGenerator(['--report-stdout', '--contrast', '1']);
		expect(report.status, report.stderr).toBe(0);
		expect(report.stdout).toContain('Texto (≥ 7:1)');
		expect(report.stdout).toContain('Pisos de alto contraste');
		expect(report.stdout).not.toContain('exceção (escuro)');
	});
});
