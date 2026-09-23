import { defineConfig, presetUno, presetIcons, transformerDirectives } from 'unocss';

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
			'on-accent': 'var(--on-accent)',
			rule: 'var(--rule)',
			danger: 'var(--danger)',
			surface: 'var(--surface)'
		},
		fontFamily: {
			display: 'var(--font-display)',
			serif: 'var(--font-serif)',
			sans: 'var(--font-serif)'
		},
		borderRadius: {
			md: '2px'
		}
	},
	shortcuts: {
		/* Editorial actions — ruled ink, not SaaS pills */
		'btn-primary':
			'inline-flex min-h-10 cursor-pointer items-center justify-center border border-accent bg-accent px-5 py-2 font-serif text-[0.95rem] tracking-wide text-on-accent transition-[background-color,color,opacity] hover:bg-ink hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-40',
		'btn-secondary':
			'inline-flex min-h-10 cursor-pointer items-center justify-center border border-transparent border-b-rule bg-transparent px-1 py-2 font-serif text-[0.95rem] tracking-wide text-ink transition-colors hover:border-b-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-40',
		'btn-outline':
			'inline-flex min-h-10 cursor-pointer items-center justify-center border border-rule bg-transparent px-4 py-2 font-serif text-[0.95rem] tracking-wide text-ink transition-colors hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft disabled:cursor-not-allowed disabled:opacity-40',
		'chip-btn':
			'inline-flex min-h-9 cursor-pointer items-center justify-center border border-rule bg-transparent px-3 text-sm font-serif text-ink transition-colors hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft',
		'chip-btn-active':
			'inline-flex min-h-9 cursor-pointer items-center justify-center border border-accent bg-accent px-3 text-sm font-serif text-on-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft',
		'field-input':
			'w-full min-h-10 border-0 border-b border-rule bg-transparent px-0 py-2 font-serif text-ink placeholder:text-ink-muted focus-visible:border-b-accent focus-visible:outline-none'
	}
});
