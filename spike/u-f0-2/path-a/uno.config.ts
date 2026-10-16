import { defineConfig, presetUno, transformerDirectives } from 'unocss';

const c = (n: string) => `var(--md-sys-color-${n})`;

export default defineConfig({
	presets: [presetUno()],
	transformers: [transformerDirectives()],
	theme: {
		colors: Object.fromEntries(
			[
				'primary',
				'on-primary',
				'primary-container',
				'on-primary-container',
				'secondary',
				'on-secondary',
				'secondary-container',
				'on-secondary-container',
				'tertiary',
				'on-tertiary',
				'error',
				'on-error',
				'error-container',
				'on-error-container',
				'surface',
				'on-surface',
				'surface-variant',
				'on-surface-variant',
				'surface-container-lowest',
				'surface-container-low',
				'surface-container',
				'surface-container-high',
				'surface-container-highest',
				'outline',
				'outline-variant',
				'inverse-surface',
				'inverse-on-surface',
				'inverse-primary',
				'scrim'
			].map((n) => [n, c(n)])
		),
		borderRadius: {
			none: 'var(--md-sys-shape-corner-none)',
			xs: 'var(--md-sys-shape-corner-extra-small)',
			sm: 'var(--md-sys-shape-corner-small)',
			md: 'var(--md-sys-shape-corner-medium)',
			lg: 'var(--md-sys-shape-corner-large)',
			xl: 'var(--md-sys-shape-corner-extra-large)',
			full: 'var(--md-sys-shape-corner-full)'
		},
		fontFamily: {
			brand: 'var(--md-ref-typeface-brand)',
			plain: 'var(--md-ref-typeface-plain)',
			sans: 'var(--md-ref-typeface-plain)'
		},
		breakpoints: {
			m: '600px',
			x: '840px',
			l: '1200px',
			xl: '1600px'
		}
	},
	shortcuts: {
		'state-layer':
			'relative before:content-[""] before:absolute before:inset-0 before:rounded-[inherit] before:bg-current before:opacity-0 before:pointer-events-none hover:before:opacity-[var(--md-sys-state-hover-state-layer-opacity)] focus-visible:before:opacity-[var(--md-sys-state-focus-state-layer-opacity)] active:before:opacity-[var(--md-sys-state-pressed-state-layer-opacity)]',
		'btn-m3-filled':
			'state-layer inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full bg-primary px-6 font-sans text-sm font-medium text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40'
	}
});
