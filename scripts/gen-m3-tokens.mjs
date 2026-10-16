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

export const SEED = '#1e4d6b';
export const MCU_PACKAGE = '@material/material-color-utilities@0.4.0';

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

/**
 * Superfície do currículo — hex atuais de `.paper-sheet` em `src/app.css`.
 * Fora do esquema dinâmico; não copiam o light scheme gerado.
 */
export const PAPER_TOKENS = {
	'--intro-paper-canvas': '#f3efe6',
	'--intro-paper-canvas-muted': '#e8e2d6',
	'--intro-paper-surface': '#faf7f1',
	'--intro-paper-ink': '#1a2330',
	'--intro-paper-ink-muted': '#5a6574',
	'--intro-paper-accent': '#1e4d6b',
	'--intro-paper-accent-soft': '#c5d7e4',
	'--intro-paper-rule': '#cfc6b6',
	'--intro-paper-danger': '#8b2e2e',
	'--intro-paper-caution': '#6e4b2a',
	'--intro-paper-on-accent': '#f3efe6',
	'--intro-paper-danger-wash': `color-mix(
		in srgb,
		var(--intro-paper-danger) 9%,
		var(--intro-paper-surface)
	)`,
	'--intro-paper-caution-wash': `color-mix(
		in srgb,
		var(--intro-paper-caution) 12%,
		var(--intro-paper-surface)
	)`,
	'--intro-paper-ok-wash': `color-mix(
		in srgb,
		var(--intro-paper-accent) 12%,
		var(--intro-paper-surface)
	)`
};

export const kebab = (name) => name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export const cssVar = (role) => `--md-sys-color-${kebab(role)}`;

export function schemeRoles(dark) {
	const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), dark, 0);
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

function mdBlock(map) {
	return COLOR_ROLES.map((role) => `\t${cssVar(role)}: ${map[role]};`).join('\n');
}

function paperBlock() {
	return Object.entries(PAPER_TOKENS)
		.map(([name, value]) => `\t${name}: ${value};`)
		.join('\n');
}

export function generateCss() {
	const light = schemeRoles(false);
	const dark = schemeRoles(true);
	return `/*
 * gerado, não editar
 *
 * Fonte: scripts/gen-m3-tokens.mjs
 * Semente: ${SEED} (acento atual do Intro)
 * Biblioteca: ${MCU_PACKAGE} (Apache-2.0)
 * Esquema: SchemeTonalSpot, contraste 0
 *
 * --md-sys-color-* = esquema dinâmico claro/escuro.
 * --intro-paper-* = superfície fixa do currículo (.paper-sheet); fora do
 * esquema dinâmico. Sem aliases (--canvas etc.) e sem overrides de marca.
 * Este arquivo não é importado pelo app (U-F2-2).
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

if (import.meta.main) {
	const stdout = process.argv.includes('--stdout');
	const css = generateCss();

	if (stdout) {
		process.stdout.write(css);
	} else {
		const outPath = join(import.meta.dir, '../src/lib/theme/m3-tokens.generated.css');
		mkdirSync(dirname(outPath), { recursive: true });
		writeFileSync(outPath, css);
		console.error(`wrote ${outPath}`);
	}
}
