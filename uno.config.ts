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
			md: '2px'
		}
	},
	shortcuts: {
		/* Editorial actions — ruled ink, not SaaS pills */
		'btn-primary':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center border border-accent bg-accent px-5 py-2 font-serif text-[0.95rem] tracking-wide text-on-accent transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'btn-secondary':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center border border-transparent border-b-ink bg-transparent px-1 py-2 font-serif text-[0.95rem] tracking-wide text-ink transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'btn-outline':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center border border-accent bg-transparent px-4 py-2 font-serif text-[0.95rem] tracking-wide text-ink transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'chip-btn':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center border border-accent bg-transparent px-3 text-sm font-serif text-ink transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'chip-btn-active':
			'inline-flex min-h-[48px] min-w-[48px] cursor-pointer items-center justify-center border border-accent bg-accent px-3 text-sm font-serif text-on-accent transition-opacity focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
		'field-input':
			'w-full min-h-12 border-0 border-b border-accent bg-transparent px-0 py-2 font-serif text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
	}
});
