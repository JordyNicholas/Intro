import {
	defineConfig,
	presetUno,
	presetIcons,
	transformerDirectives
} from 'unocss';

export default defineConfig({
	presets: [presetUno(), presetIcons({ scale: 1.1 })],
	transformers: [transformerDirectives()],
	theme: {
		colors: {
			canvas: 'var(--canvas)',
			'canvas-muted': 'var(--canvas-muted)',
			ink: 'var(--ink)',
			'ink-muted': 'var(--ink-muted)',
			accent: 'var(--accent)',
			'accent-soft': 'var(--accent-soft)',
			rule: 'var(--rule)',
			danger: 'var(--danger)',
			surface: 'var(--surface)'
		},
		fontFamily: {
			display: 'var(--font-display)',
			sans: 'var(--font-sans)'
		}
	},
	shortcuts: {
		'btn-primary':
			'inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-5 text-base font-medium text-canvas transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft',
		'btn-secondary':
			'inline-flex min-h-11 items-center justify-center rounded-md border border-rule bg-transparent px-5 text-base font-medium text-ink transition-colors hover:bg-canvas-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft',
		'field-input':
			'w-full min-h-11 rounded-md border border-rule bg-surface px-3 text-ink placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft'
	}
});
