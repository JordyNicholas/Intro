/**
 * Gera tokens M3 a partir da semente do Intro (--accent claro = #1e4d6b).
 * Rodar com Bun: `bun spike/u-f0-2/scripts/gen-m3-tokens.mjs`
 *
 * Caminho A escreve --md-sys-color-* (material-web).
 * Caminho B escreve os mesmos valores como --m3c-* (m3-svelte) + alias.
 */
import {
	argbFromHex,
	hexFromArgb,
	Hct,
	SchemeTonalSpot,
	MaterialDynamicColors as M
} from '@material/material-color-utilities';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED = '#1e4d6b';
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../shared');

const roles = [
	'primary',
	'onPrimary',
	'primaryContainer',
	'onPrimaryContainer',
	'secondary',
	'onSecondary',
	'secondaryContainer',
	'onSecondaryContainer',
	'tertiary',
	'onTertiary',
	'tertiaryContainer',
	'onTertiaryContainer',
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
	'outline',
	'outlineVariant',
	'surfaceDim',
	'surfaceBright',
	'surfaceContainerLowest',
	'surfaceContainerLow',
	'surfaceContainer',
	'surfaceContainerHigh',
	'surfaceContainerHighest',
	'inverseSurface',
	'inverseOnSurface',
	'inversePrimary',
	'surfaceTint',
	'shadow',
	'scrim'
];

const kebab = (s) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

const schemeRoles = (dark) => {
	const s = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), dark, 0);
	const out = {};
	for (const r of roles) {
		out[r] = hexFromArgb(M[r].getArgb(s));
	}
	return out;
};

const light = schemeRoles(false);
const dark = schemeRoles(true);

const mdBlock = (map) =>
	roles.map((r) => `  --md-sys-color-${kebab(r)}: ${map[r]};`).join('\n');

const m3cBlock = (map) =>
	roles.map((r) => `  --m3c-${kebab(r)}: ${map[r]};`).join('\n');

const extras = (map) => {
	// Aproximações dos papéis "subtle" do m3-svelte (não existem no MCU oficial 0.4.0).
	return [
		`  --m3c-primary-container-subtle: color-mix(in srgb, ${map.primary} 16%, ${map.surface});`,
		`  --m3c-on-primary-container-subtle: ${map.onSurface};`,
		`  --m3c-secondary-container-subtle: color-mix(in srgb, ${map.secondary} 16%, ${map.surface});`,
		`  --m3c-on-secondary-container-subtle: ${map.onSurface};`,
		`  --m3c-tertiary-container-subtle: color-mix(in srgb, ${map.tertiary} 16%, ${map.surface});`,
		`  --m3c-on-tertiary-container-subtle: ${map.onSurface};`,
		`  --m3c-error-container-subtle: color-mix(in srgb, ${map.error} 16%, ${map.surface});`,
		`  --m3c-on-error-container-subtle: ${map.onErrorContainer};`,
		`  --m3c-on-on-primary: ${map.primary};`
	].join('\n');
};

const sharedShape = `:root {
  --md-sys-shape-corner-none: 0;
  --md-sys-shape-corner-extra-small: 4px;
  --md-sys-shape-corner-small: 8px;
  --md-sys-shape-corner-medium: 12px;
  --md-sys-shape-corner-large: 16px;
  --md-sys-shape-corner-large-increased: 20px;
  --md-sys-shape-corner-extra-large: 28px;
  --md-sys-shape-corner-full: 9999px;
  --md-sys-state-hover-state-layer-opacity: 0.08;
  --md-sys-state-focus-state-layer-opacity: 0.10;
  --md-sys-state-pressed-state-layer-opacity: 0.10;
  --md-sys-state-dragged-state-layer-opacity: 0.16;
  --md-ref-typeface-brand: 'Roboto Flex Variable', 'Roboto Flex', Roboto, system-ui, sans-serif;
  --md-ref-typeface-plain: 'Roboto Flex Variable', 'Roboto Flex', Roboto, system-ui, sans-serif;
}
`;

const pathA = `/* gerado por scripts/gen-m3-tokens.mjs — semente ${SEED} */
:root, [data-theme="light"] {
  color-scheme: light;
${mdBlock(light)}
}
[data-theme="dark"] {
  color-scheme: dark;
${mdBlock(dark)}
}
${sharedShape}
`;

const pathB = `/* gerado por scripts/gen-m3-tokens.mjs — semente ${SEED}
 * --md-sys-* (oficial) + alias --m3c-* (m3-svelte). Fonte: Roboto Flex (não Google Sans Flex).
 */
:root, [data-theme="light"] {
  color-scheme: light;
${mdBlock(light)}
${m3cBlock(light)}
${extras(light)}
  --m3-font: 'Roboto Flex Variable', 'Roboto Flex', Roboto, system-ui, sans-serif;
}
[data-theme="dark"] {
  color-scheme: dark;
${mdBlock(dark)}
${m3cBlock(dark)}
${extras(dark)}
  --m3-font: 'Roboto Flex Variable', 'Roboto Flex', Roboto, system-ui, sans-serif;
}
${sharedShape}
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'tokens-path-a.css'), pathA);
writeFileSync(resolve(outDir, 'tokens-path-b.css'), pathB);
writeFileSync(
	resolve(outDir, 'tokens-values.json'),
	JSON.stringify({ seed: SEED, generatedAt: new Date().toISOString(), light, dark }, null, 2)
);
console.log(`seed=${SEED}`);
console.log(`light.primary=${light.primary} dark.primary=${dark.primary}`);
console.log(`wrote ${outDir}/tokens-path-a.css`);
console.log(`wrote ${outDir}/tokens-path-b.css`);
