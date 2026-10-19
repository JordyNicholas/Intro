#!/usr/bin/env bun
/**
 * Gera o esquema Material 3 claro/escuro a partir da semente do Intro.
 * Uso: bun run gen:m3-tokens
 *      bun ./scripts/gen-m3-tokens.mjs --stdout
 *
 * Não importa o CSS no app (U-F2-2). Tokens paper são hex fixos, fora do esquema.
 */
import {
	argbFromHex,
	hexFromArgb,
	Hct,
	SchemeTonalSpot,
	MaterialDynamicColors as M
} from '@material/material-color-utilities';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
	DECORATIVE_PAIRS,
	OUTLINE_FOCUS_EXCEPTIONS,
	OUTLINE_FOCUS_PAIRS,
	TEXT_PAIRS,
	outlineContrastFloor,
	textContrastFloor
} from '../src/lib/theme/m3-contrast-pairs.ts';

export const SEED = '#1e4d6b';
export const MCU_PACKAGE = '@material/material-color-utilities@0.4.0';

/** outline-variant: só divisores. Borda funcional (input, botão, chip, foco) usa outline. WCAG 1.4.11. */
export const OUTLINE_VARIANT_DECORATIVE_ONLY = true;

/**
 * No escuro, outline / surface-variant < 3:1 (SchemeTonalSpot). Sem override de marca:
 * não usar outline como borda funcional sobre surface-variant no escuro.
 */
export const OUTLINE_ON_SURFACE_VARIANT_DARK_RESTRICTED = true;

/** Papéis M3 de cor (sys), na ordem do spec. Sem palette key colors. */
export const COLOR_ROLES = [
	'primary',
	'onPrimary',
	'primaryContainer',
	'onPrimaryContainer',
	'primaryFixed',
	'primaryFixedDim',
	'onPrimaryFixed',
	'onPrimaryFixedVariant',
	'secondary',
	'onSecondary',
	'secondaryContainer',
	'onSecondaryContainer',
	'secondaryFixed',
	'secondaryFixedDim',
	'onSecondaryFixed',
	'onSecondaryFixedVariant',
	'tertiary',
	'onTertiary',
	'tertiaryContainer',
	'onTertiaryContainer',
	'tertiaryFixed',
	'tertiaryFixedDim',
	'onTertiaryFixed',
	'onTertiaryFixedVariant',
	'error',
	'onError',
	'errorContainer',
	'onErrorContainer',
	'background',
	'onBackground',
	'surface',
	'onSurface',
	'surfaceVariant',
	'onSurfaceVariant',
	'surfaceDim',
	'surfaceBright',
	'surfaceContainerLowest',
	'surfaceContainerLow',
	'surfaceContainer',
	'surfaceContainerHigh',
	'surfaceContainerHighest',
	'surfaceTint',
	'outline',
	'outlineVariant',
	'inverseSurface',
	'inverseOnSurface',
	'inversePrimary',
	'shadow',
	'scrim'
];

/** Mistura sRGB (mesmo modelo do `color-mix(in srgb, A p%, B)`). */
export function parseRgb(hex) {
	const h = hex.replace('#', '');
	return {
		r: Number.parseInt(h.slice(0, 2), 16),
		g: Number.parseInt(h.slice(2, 4), 16),
		b: Number.parseInt(h.slice(4, 6), 16)
	};
}

export function mixSrgbHex(fgHex, percentFg, bgHex) {
	const fg = parseRgb(fgHex);
	const bg = parseRgb(bgHex);
	const p = percentFg / 100;
	const ch = (a, b) => Math.round(a * p + b * (1 - p));
	const toHex = (n) => n.toString(16).padStart(2, '0');
	return `#${toHex(ch(fg.r, bg.r))}${toHex(ch(fg.g, bg.g))}${toHex(ch(fg.b, bg.b))}`;
}

/**
 * Superfície do currículo — hex atuais de `.paper-sheet` em `src/app.css`.
 * Fora do esquema dinâmico; não copiam o light scheme gerado.
 * Washes: hex pré-calculado (Safari 16.0 não aplica color-mix em custom property).
 */
export const PAPER_SURFACE = '#faf7f1';
export const PAPER_DANGER = '#8b2e2e';
export const PAPER_CAUTION = '#6e4b2a';
export const PAPER_ACCENT = '#1e4d6b';

export const PAPER_WASH_HEX = {
	'--intro-paper-danger-wash': mixSrgbHex(PAPER_DANGER, 9, PAPER_SURFACE),
	'--intro-paper-caution-wash': mixSrgbHex(PAPER_CAUTION, 12, PAPER_SURFACE),
	'--intro-paper-ok-wash': mixSrgbHex(PAPER_ACCENT, 12, PAPER_SURFACE)
};

export const PAPER_TOKENS = {
	'--intro-paper-canvas': '#f3efe6',
	'--intro-paper-canvas-muted': '#e8e2d6',
	'--intro-paper-surface': PAPER_SURFACE,
	'--intro-paper-ink': '#1a2330',
	'--intro-paper-ink-muted': '#5a6574',
	'--intro-paper-accent': PAPER_ACCENT,
	'--intro-paper-accent-soft': '#c5d7e4',
	'--intro-paper-rule': '#cfc6b6',
	'--intro-paper-danger': PAPER_DANGER,
	'--intro-paper-caution': PAPER_CAUTION,
	'--intro-paper-on-accent': '#f3efe6',
	...PAPER_WASH_HEX
};

export const DEFAULT_CONTRAST = 0;
export const CONTRAST_MIN = -1;
export const CONTRAST_MAX = 1;

export const kebab = (name) => name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export const cssVar = (role) => `--md-sys-color-${kebab(role)}`;

export function parseContrastLevel(raw) {
	if (raw === undefined) return DEFAULT_CONTRAST;
	const text = String(raw).trim();
	if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) {
		throw new Error(`--contrast deve ser um número no intervalo −1…1 (recebido: ${raw})`);
	}
	const n = Number(text);
	if (!Number.isFinite(n) || n < CONTRAST_MIN || n > CONTRAST_MAX) {
		throw new Error(`--contrast deve estar no intervalo −1…1 (recebido: ${n})`);
	}
	return n;
}

export function schemeRoles(dark, contrastLevel = DEFAULT_CONTRAST) {
	const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), dark, contrastLevel);
	/** @type {Record<string, string>} */
	const out = {};
	for (const role of COLOR_ROLES) {
		const color = M[role];
		if (!color || typeof color.getArgb !== 'function') {
			throw new Error(`MCU 0.4.0 não expõe o papel ${role}`);
		}
		out[role] = hexFromArgb(color.getArgb(scheme)).toLowerCase();
	}
	return out;
}

export function schemeTokens(dark, contrastLevel = DEFAULT_CONTRAST) {
	/** @type {Record<string, string>} */
	const out = {};
	for (const [role, hex] of Object.entries(schemeRoles(dark, contrastLevel))) {
		out[kebab(role)] = hex;
	}
	return out;
}

function mdBlock(map) {
	return COLOR_ROLES.map((role) => `\t${cssVar(role)}: ${map[role]};`).join('\n');
}

function paperBlock() {
	return Object.entries(PAPER_TOKENS)
		.map(([name, value]) => `\t${name}: ${value};`)
		.join('\n');
}

function relativeLuminance(hex) {
	const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
	const linear = rgb.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
	);
	return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(a, b) {
	const left = relativeLuminance(a);
	const right = relativeLuminance(b);
	const [hi, lo] = left > right ? [left, right] : [right, left];
	return (hi + 0.05) / (lo + 0.05);
}

function pairResult(fg, bg, lightOk, darkOk, kind) {
	if (kind === 'decorative') return 'só decorativo';
	const exception = OUTLINE_FOCUS_EXCEPTIONS.find((item) => item.fg === fg && item.bg === bg);
	// Rótulo só quando o claro passa e o escuro não (S7).
	if (exception && lightOk && !darkOk) {
		return 'exceção (escuro)';
	}
	if (lightOk && darkOk) return 'passa';
	return 'FALHA';
}

function reportRows(light, dark, pairs, floor, kind) {
	return pairs
		.map(([fg, bg]) => {
			const lightRatio = contrastRatio(light[fg], light[bg]);
			const darkRatio = contrastRatio(dark[fg], dark[bg]);
			const result = pairResult(fg, bg, lightRatio >= floor, darkRatio >= floor, kind);
			return `| \`${fg}\` / \`${bg}\` | ${lightRatio.toFixed(3)} | ${darkRatio.toFixed(3)} | ${floor} | ${result} |`;
		})
		.join('\n');
}

export function generateContrastReport(contrastLevel = DEFAULT_CONTRAST) {
	const light = schemeTokens(false, contrastLevel);
	const dark = schemeTokens(true, contrastLevel);
	const textFloor = textContrastFloor(contrastLevel);
	const outlineFloor = outlineContrastFloor(contrastLevel);
	const textHeading = textFloor >= 7 ? '7:1' : '4,5:1';
	const highNote =
		contrastLevel >= 1
			? '\nPisos de alto contraste (nível ≥ 1): texto ≥ 7:1 (WCAG AAA). Outline permanece ≥ 3:1.\n'
			: '';
	return `# Contraste M3 (gerado, não editar)

Fonte: \`scripts/gen-m3-tokens.mjs\` (\`bun run gen:m3-tokens\`).
Semente: \`${SEED}\`. Biblioteca: ${MCU_PACKAGE}. SchemeTonalSpot, contraste ${contrastLevel}.
Fórmula: WCAG 2.x, luminância relativa sRGB (limiar 0,04045).
${highNote}
\`outline-variant\` é somente decorativo (WCAG 1.4.11). No escuro, não usar
\`outline\` como borda funcional sobre \`surface-variant\`.

## Texto (≥ ${textHeading})

| Par | Claro | Escuro | Piso | Resultado |
| --- | ---: | ---: | --- | --- |
${reportRows(light, dark, TEXT_PAIRS, textFloor, 'text')}

## Outline / foco (≥ 3:1)

| Par | Claro | Escuro | Piso | Resultado |
| --- | ---: | ---: | --- | --- |
${reportRows(light, dark, OUTLINE_FOCUS_PAIRS, outlineFloor, 'outline')}

## Decorativo (isento de 3:1)

| Par | Claro | Escuro | Piso | Resultado |
| --- | ---: | ---: | --- | --- |
${reportRows(light, dark, DECORATIVE_PAIRS, outlineFloor, 'decorative')}
`;
}

export function generateCss(contrastLevel = DEFAULT_CONTRAST) {
	if (!OUTLINE_VARIANT_DECORATIVE_ONLY) {
		throw new Error('outline-variant deve permanecer somente decorativo (WCAG 1.4.11)');
	}
	if (!OUTLINE_ON_SURFACE_VARIANT_DARK_RESTRICTED) {
		throw new Error(
			'não alterar o esquema M3: restrinja o uso de outline sobre surface-variant no escuro'
		);
	}
	const light = schemeRoles(false, contrastLevel);
	const dark = schemeRoles(true, contrastLevel);
	return `/*
 * gerado, não editar
 *
 * Fonte: scripts/gen-m3-tokens.mjs
 * Semente: ${SEED} (acento atual do Intro)
 * Biblioteca: ${MCU_PACKAGE} (Apache-2.0)
 * Esquema: SchemeTonalSpot, contraste ${contrastLevel}
 *
 * --md-sys-color-* = esquema dinâmico claro/escuro.
 * --intro-paper-* = superfície fixa do currículo (.paper-sheet); fora do
 * esquema dinâmico. Sem aliases (--canvas etc.) e sem overrides de marca.
 * Washes (--intro-paper-*-wash) são hex sRGB pré-calculados (Safari 16.0;
 * color-mix em custom property não tem fallback de cascata).
 * Este arquivo não é importado pelo app (U-F2-2).
 *
 * Uso de outline (WCAG 1.4.11, contraste de não texto ≥ 3:1):
 * --md-sys-color-outline-variant é SOMENTE DECORATIVO (divisores; contornos
 * de contêiner que não identificam controle). Contraste vs surface < 3:1 por
 * desenho do SchemeTonalSpot (1,618 claro / 1,969 escuro). Nunca use como
 * único limite de input, botão, chip, foco ou estado: use
 * --md-sys-color-outline (≥ 3:1 contra surface).
 * OUTLINE_VARIANT_DECORATIVE_ONLY = true
 *
 * Restrição (esquema M3 padrão, sem override): no tema escuro,
 * outline / surface-variant = 2,956 (< 3:1).
 * Não usar outline como borda funcional sobre surface-variant no escuro.
 * OUTLINE_ON_SURFACE_VARIANT_DARK_RESTRICTED = true
 */

:root,
[data-theme='light'] {
	color-scheme: light;
${mdBlock(light)}
}

[data-theme='dark'] {
	color-scheme: dark;
${mdBlock(dark)}
}

:root {
${paperBlock()}
}
`;
}

function argValue(name) {
	const prefix = `--${name}=`;
	const equals = process.argv.find((item) => item.startsWith(prefix));
	if (equals) return equals.slice(prefix.length);
	const index = process.argv.indexOf(`--${name}`);
	if (index >= 0) return process.argv[index + 1];
	return undefined;
}

if (import.meta.main) {
	const stdout = process.argv.includes('--stdout');
	const reportStdout = process.argv.includes('--report-stdout');
	const contrastRaw = argValue('contrast');
	let contrastLevel;
	try {
		contrastLevel = parseContrastLevel(contrastRaw);
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}

	if (reportStdout) {
		process.stdout.write(generateContrastReport(contrastLevel));
	} else if (stdout) {
		process.stdout.write(generateCss(contrastLevel));
	} else if (contrastLevel !== DEFAULT_CONTRAST) {
		console.error(
			'contraste ≠ 0 só com --stdout ou --report-stdout (não sobrescreve o artefato commitado)'
		);
		process.exit(1);
	} else {
		const cssPath = join(import.meta.dir, '../src/lib/theme/m3-tokens.generated.css');
		const reportPath = join(import.meta.dir, '../docs/reference/m3-contrast.generated.md');
		mkdirSync(dirname(cssPath), { recursive: true });
		mkdirSync(dirname(reportPath), { recursive: true });
		writeFileSync(cssPath, generateCss(contrastLevel));
		writeFileSync(reportPath, generateContrastReport(contrastLevel));
		console.error(`wrote ${cssPath}`);
		console.error(`wrote ${reportPath}`);
	}
}
