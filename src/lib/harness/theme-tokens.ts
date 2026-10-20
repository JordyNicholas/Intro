import { declarationsForSelector } from './css-rules';

export const HARNESS_THEME_PROPS = [
	'--canvas',
	'--canvas-muted',
	'--surface',
	'--ink',
	'--ink-muted',
	'--accent',
	'--accent-soft',
	'--rule',
	'--danger',
	'--caution',
	'--on-accent',
	'--danger-wash',
	'--caution-wash',
	'--ok-wash',
	'--backdrop',
	'color-scheme'
] as const;

export type HarnessThemeScheme = 'light' | 'dark';

export function harnessThemeVars(
	appCss: string,
	scheme: HarnessThemeScheme
): Record<(typeof HARNESS_THEME_PROPS)[number], string> {
	const selector = scheme === 'dark' ? ":root[data-theme='dark']" : ':root';
	const decls = declarationsForSelector(appCss, selector);
	const out = {} as Record<(typeof HARNESS_THEME_PROPS)[number], string>;
	for (const prop of HARNESS_THEME_PROPS) {
		const value = decls[prop];
		if (!value) throw new Error(`missing ${prop} in ${selector}`);
		out[prop] = value;
	}
	return out;
}

export function harnessThemeStyle(appCss: string, theme: 'light' | 'dark' | 'paper-sheet'): string {
	const scheme: HarnessThemeScheme = theme === 'dark' ? 'dark' : 'light';
	const vars = harnessThemeVars(appCss, scheme);
	return HARNESS_THEME_PROPS.map((prop) => `${prop}: ${vars[prop]}`).join('; ');
}
