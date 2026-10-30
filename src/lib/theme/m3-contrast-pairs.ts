/**
 * Fonte única das listas de pares de contraste M3.
 * Importada pelo gerador (`scripts/gen-m3-tokens.mjs`) e pelo teste.
 * Sem MCU: o teste em Node não carrega a biblioteca.
 */

export const TEXT_CONTRAST_FLOOR = 4.5;
/** Se alto contraste (nível ≥ 1) entrar no app: texto AAA. */
export const TEXT_CONTRAST_FLOOR_HIGH = 7;
export const OUTLINE_CONTRAST_FLOOR = 3;
export const HIGH_CONTRAST_LEVEL = 1;

export const TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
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
	['on-surface', 'surface-container'],
	['on-background', 'background'],
	['on-surface-variant', 'surface-variant'],
	['on-surface-variant', 'surface'],
	['on-surface-variant', 'surface-container'],
	['error', 'surface'],
	['inverse-on-surface', 'inverse-surface']
];

export const OUTLINE_FOCUS_PAIRS: ReadonlyArray<readonly [string, string]> = [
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

export const DECORATIVE_PAIRS: ReadonlyArray<readonly [string, string]> = [
	['outline-variant', 'surface']
];

/**
 * Pares outline/foco abaixo de 3:1 por desenho do SchemeTonalSpot.
 * O rótulo «exceção (escuro)» só vale quando o claro passa e o escuro não
 * (`lightOk && !darkOk`). Qualquer outro par abaixo do piso falha o teste.
 */
export const OUTLINE_FOCUS_EXCEPTIONS: ReadonlyArray<{
	theme: 'dark';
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

export function textContrastFloor(contrastLevel: number): number {
	return contrastLevel >= HIGH_CONTRAST_LEVEL ? TEXT_CONTRAST_FLOOR_HIGH : TEXT_CONTRAST_FLOOR;
}

export function outlineContrastFloor(_contrastLevel: number): number {
	return OUTLINE_CONTRAST_FLOOR;
}
