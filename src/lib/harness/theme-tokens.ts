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

function pickThemeProps(
	decls: Record<string, string>,
	where: string
): Record<(typeof HARNESS_THEME_PROPS)[number], string> {
	const out = {} as Record<(typeof HARNESS_THEME_PROPS)[number], string>;
	for (const prop of HARNESS_THEME_PROPS) {
		const value = decls[prop];
		if (!value) throw new Error(`missing ${prop} in ${where}`);
		out[prop] = value;
	}
	return out;
}

export function harnessThemeVars(
	appCss: string,
	scheme: HarnessThemeScheme
): Record<(typeof HARNESS_THEME_PROPS)[number], string> {
	const light = declarationsForSelector(appCss, ':root');
	const lightTheme = declarationsForSelector(appCss, ":root[data-theme='light']");
	if (scheme === 'light') return pickThemeProps({ ...light, ...lightTheme }, ':root');
	const dark = declarationsForSelector(appCss, ":root[data-theme='dark']");
	return pickThemeProps({ ...light, ...dark }, ":root[data-theme='dark']");
}

export function harnessThemeStyle(appCss: string, theme: 'light' | 'dark' | 'paper-sheet'): string {
	if (theme === 'paper-sheet') {
		const paper = declarationsForSelector(appCss, '.paper-sheet');
		const light = declarationsForSelector(appCss, ':root');
		const vars = pickThemeProps({ ...light, ...paper }, '.paper-sheet');
		return HARNESS_THEME_PROPS.map((prop) => `${prop}: ${vars[prop]}`).join('; ');
	}
	const vars = harnessThemeVars(appCss, theme === 'dark' ? 'dark' : 'light');
	return HARNESS_THEME_PROPS.map((prop) => `${prop}: ${vars[prop]}`).join('; ');
}
