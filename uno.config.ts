import { defineConfig, presetUno, presetIcons, transformerDirectives } from 'unocss';

export default defineConfig({
	content: {
		filesystem: ['src/**/*.svelte']
	},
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
			'on-accent': 'var(--on-accent)',
			'on-accent-container': 'var(--md-sys-color-on-primary-container)',
			rule: 'var(--rule)',
			danger: 'var(--danger)',
			surface: 'var(--surface)'
		},
		fontFamily: {
			display: 'var(--font-display)',
			serif: 'var(--font-serif)',
			sans: 'var(--font-sans)'
		},
		borderRadius: {
			'extra-small': 'var(--md-sys-shape-corner-extra-small)',
			small: 'var(--md-sys-shape-corner-small)',
			md: 'var(--md-sys-shape-corner-medium)',
			lg: 'var(--md-sys-shape-corner-large)',
			xl: 'var(--md-sys-shape-corner-extra-large)',
			full: 'var(--md-sys-shape-corner-full)'
		}
	},
	shortcuts: {
		/* M3 actions — full/pill filled, outlined, tonal; text = btn-secondary */
		'btn-primary':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-accent bg-accent px-5 py-2 font-sans text-[0.875rem] font-medium tracking-wide text-on-accent transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'btn-secondary':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-transparent bg-transparent px-4 py-2 font-sans text-[0.875rem] font-medium tracking-wide text-accent transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'btn-outline':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-accent bg-transparent px-4 py-2 font-sans text-[0.875rem] font-medium tracking-wide text-ink transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'btn-tonal':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-transparent bg-accent-soft px-5 py-2 font-sans text-[0.875rem] font-medium tracking-wide text-on-accent-container transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'chip-btn':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-accent bg-transparent px-3 text-sm font-sans font-medium text-ink transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'chip-btn-active':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center overflow-hidden rounded-full border border-accent bg-accent px-3 text-sm font-sans font-medium text-on-accent transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'field-input':
			'w-full min-h-12 rounded-extra-small border border-accent bg-transparent px-3 py-2 font-sans text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
	}
});
