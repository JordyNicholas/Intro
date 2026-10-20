/**
 * Visual harness registry (U-F0-7b).
 *
 * U-F0-7a (#87) shipped component-test infra, not a published matrix. This list
 * is the v1 components that PR used or read (ThemeToggle example; BrandMark,
 * BrandLockup, BusyBar, NoticeRegion, StudioNav, StudioLangToggle; TemplatePreview
 * in axe waivers) plus the other existing Svelte components and the shared
 * control shortcuts from ux-conventions. States apply only when the real
 * control has that state. Themes: light, dark, `.paper-sheet`.
 */
export const HARNESS_THEMES = ['light', 'dark', 'paper-sheet'] as const;
export const HARNESS_STATES = [
	'default',
	'hover',
	'focus',
	'disabled',
	'error',
	'loading',
	'empty'
] as const;

export type HarnessTheme = (typeof HARNESS_THEMES)[number];
export type HarnessState = (typeof HARNESS_STATES)[number];

export type HarnessComponentId =
	| 'theme-toggle'
	| 'studio-lang-toggle'
	| 'studio-nav'
	| 'brand-mark'
	| 'brand-lockup'
	| 'busy-bar'
	| 'notice-region'
	| 'template-preview'
	| 'template-picker'
	| 'letter-template-picker'
	| 'sample-cv-dialog'
	| 'letter-editor'
	| 'btn-primary'
	| 'btn-secondary'
	| 'btn-outline'
	| 'field-input'
	| 'chip-btn';

export type HarnessComponentSpec = {
	id: HarnessComponentId;
	label: string;
	file: string;
	states: readonly HarnessState[];
};

export type HarnessCell = {
	id: string;
	component: HarnessComponentId;
	state: HarnessState;
	theme: HarnessTheme;
};

export const HARNESS_COMPONENTS: readonly HarnessComponentSpec[] = [
	{
		id: 'theme-toggle',
		label: 'ThemeToggle',
		file: 'src/lib/components/studio/ThemeToggle.svelte',
		states: ['default', 'hover', 'focus']
	},
	{
		id: 'studio-lang-toggle',
		label: 'StudioLangToggle',
		file: 'src/lib/components/studio/StudioLangToggle.svelte',
		states: ['default', 'hover', 'focus']
	},
	{
		id: 'studio-nav',
		label: 'StudioNav',
		file: 'src/lib/components/studio/StudioNav.svelte',
		states: ['default', 'hover', 'focus']
	},
	{
		id: 'brand-mark',
		label: 'BrandMark',
		file: 'src/lib/components/brand/BrandMark.svelte',
		states: ['default']
	},
	{
		id: 'brand-lockup',
		label: 'BrandLockup',
		file: 'src/lib/components/brand/BrandLockup.svelte',
		states: ['default']
	},
	{
		id: 'busy-bar',
		label: 'BusyBar',
		file: 'src/lib/components/BusyBar.svelte',
		states: ['loading']
	},
	{
		id: 'notice-region',
		label: 'NoticeRegion',
		file: 'src/lib/components/NoticeRegion.svelte',
		states: ['default', 'error', 'empty']
	},
	{
		id: 'template-preview',
		label: 'TemplatePreview',
		file: 'src/lib/components/cv/TemplatePreview.svelte',
		states: ['default', 'hover', 'empty']
	},
	{
		id: 'template-picker',
		label: 'TemplatePicker',
		file: 'src/lib/components/cv/TemplatePicker.svelte',
		states: ['default', 'empty']
	},
	{
		id: 'letter-template-picker',
		label: 'LetterTemplatePicker',
		file: 'src/lib/components/letter/LetterTemplatePicker.svelte',
		states: ['default', 'empty']
	},
	{
		id: 'sample-cv-dialog',
		label: 'SampleCvDialog',
		file: 'src/lib/components/cv/SampleCvDialog.svelte',
		states: ['default', 'empty']
	},
	{
		id: 'letter-editor',
		label: 'LetterEditor',
		file: 'src/lib/components/LetterEditor.svelte',
		states: ['default', 'empty']
	},
	{
		id: 'btn-primary',
		label: 'btn-primary',
		file: 'uno.config.ts',
		states: ['default', 'hover', 'focus', 'disabled']
	},
	{
		id: 'btn-secondary',
		label: 'btn-secondary',
		file: 'uno.config.ts',
		states: ['default', 'hover', 'focus', 'disabled']
	},
	{
		id: 'btn-outline',
		label: 'btn-outline',
		file: 'uno.config.ts',
		states: ['default', 'hover', 'focus', 'disabled']
	},
	{
		id: 'field-input',
		label: 'field-input',
		file: 'uno.config.ts',
		states: ['default', 'focus', 'disabled', 'error', 'empty']
	},
	{
		id: 'chip-btn',
		label: 'chip-btn',
		file: 'uno.config.ts',
		states: ['default', 'hover', 'focus', 'disabled', 'error']
	}
];

export function harnessCellId(
	component: HarnessComponentId,
	state: HarnessState,
	theme: HarnessTheme
): string {
	return `${component}--${state}--${theme}`;
}

/** Locked U-F0-5 inventory. Adding a state or theme must update this and the PNGs. */
export const HARNESS_CELL_COUNT = 144;

/**
 * Wide product layouts that clip in a 264px cell (QA #91). They take the
 * full section row so the PNG matches the app.
 * Empty SampleCvDialog stays a compact cell — the dialog is closed.
 */
export function harnessCellSpansRow(cell: Pick<HarnessCell, 'component' | 'state'>): boolean {
	if (cell.component === 'studio-nav') return true;
	if (cell.component === 'template-picker' && cell.state === 'default') return true;
	if (cell.component === 'sample-cv-dialog' && cell.state === 'default') return true;
	return false;
}

/** Height / overflow chrome. CSS must not use [data-harness-state|component]. */
export function harnessCellChromeClass(cell: Pick<HarnessCell, 'component' | 'state'>): string {
	if (cell.component === 'field-input' && cell.state === 'error')
		return 'harness-cell--h-field-error';
	if (cell.component === 'letter-editor') return 'harness-cell--h-letter-editor';
	if (cell.component === 'letter-template-picker' && cell.state === 'default') {
		return 'harness-cell--h-letter-picker';
	}
	if (cell.component === 'notice-region' && cell.state === 'default')
		return 'harness-cell--h-notice';
	if (cell.component === 'notice-region' && cell.state === 'error')
		return 'harness-cell--h-notice-error';
	if (cell.component === 'sample-cv-dialog' && cell.state === 'default')
		return 'harness-cell--h-dialog';
	if (cell.component === 'template-picker' && cell.state === 'default')
		return 'harness-cell--h-picker';
	if (cell.component === 'template-preview') return 'harness-cell--h-preview';
	return '';
}

export function harnessCells(): HarnessCell[] {
	return HARNESS_COMPONENTS.flatMap((spec) =>
		spec.states.flatMap((state) =>
			HARNESS_THEMES.map((theme) => ({
				id: harnessCellId(spec.id, state, theme),
				component: spec.id,
				state,
				theme
			}))
		)
	);
}

export const HARNESS_DATA_ATTRS = {
	cell: 'data-harness-cell',
	component: 'data-harness-component',
	state: 'data-harness-state',
	theme: 'data-harness-theme'
} as const;
