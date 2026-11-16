import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

describe('M3 shape scale', () => {
	const css = read('src/app.css');
	const uno = read('uno.config.ts');
	const conventions = read('docs/reference/ux-conventions.md');

	it('defines the corner tokens and drops the 2px brand radius', () => {
		expect(css).toContain('--md-sys-shape-corner-extra-small: 0.25rem;');
		expect(css).toContain('--md-sys-shape-corner-small: 0.5rem;');
		expect(css).toContain('--md-sys-shape-corner-medium: 0.75rem;');
		expect(css).toContain('--md-sys-shape-corner-large: 1rem;');
		expect(css).toContain('--md-sys-shape-corner-extra-large: 1.75rem;');
		expect(css).toContain('--md-sys-shape-corner-full: 9999px;');
		expect(uno).not.toContain("md: '2px'");
		expect(uno).toContain("full: 'var(--md-sys-shape-corner-full)'");
		expect(conventions).not.toContain('sharp corners');
		expect(conventions).toContain('full/pill');
	});

	it('pills product chrome and leaves document surfaces square', () => {
		expect(css).toContain('.m3-btn {');
		expect(css).toContain('border-radius: var(--md-sys-shape-corner-full);');
		expect(css).not.toContain('border-radius: 1.25rem;');
		expect(css).toContain('.file-btn {');
		expect(css).toContain('.notice {');
		expect(css).toContain('border-radius: var(--md-sys-shape-corner-medium);');
		expect(css).toContain('.m3-field__control {');
		expect(css).toContain('border-radius: var(--md-sys-shape-corner-extra-small);');
		expect(css).toContain('.m3-dialog__content {');
		expect(css).toContain('border-radius: var(--md-sys-shape-corner-extra-large);');

		const editor = read('src/lib/components/LetterEditor.svelte');
		const surface = editor.slice(
			editor.indexOf('.letter-editor-surface {'),
			editor.indexOf('}', editor.indexOf('.letter-editor-surface {'))
		);
		expect(surface).toContain('border-radius: 0');
		expect(read('src/app.css')).toContain('.paper-sheet {');
		const paper = css.slice(css.indexOf('.paper-sheet {'), css.indexOf('html {'));
		expect(paper).not.toContain('border-radius');

		expect(read('src/lib/components/studio/ThemeToggle.svelte')).toContain(
			'border-radius: var(--md-sys-shape-corner-full);'
		);
		expect(read('src/lib/components/ui/Button.svelte')).toContain('rounded-full');
		expect(uno).not.toContain("'btn-tonal':");
		expect(uno).not.toContain('Editorial actions');
	});
});
