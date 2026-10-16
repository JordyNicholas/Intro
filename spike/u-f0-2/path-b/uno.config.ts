import { defineConfig, presetUno, transformerDirectives } from 'unocss';
import m3 from 'm3-svelte/etc/unocss-preset';

export default defineConfig({
	presets: [presetUno(), m3()],
	transformers: [transformerDirectives()],
	theme: {
		breakpoints: {
			m: '600px',
			x: '840px',
			l: '1200px',
			xl: '1600px'
		}
	},
	shortcuts: {
		'state-layer':
			'relative before:content-[""] before:absolute before:inset-0 before:rounded-[inherit] before:bg-current before:opacity-0 before:pointer-events-none hover:before:opacity-[var(--md-sys-state-hover-state-layer-opacity)] focus-visible:before:opacity-[var(--md-sys-state-focus-state-layer-opacity)] active:before:opacity-[var(--md-sys-state-pressed-state-layer-opacity)]'
	}
});
