import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

function block(css: string, start: string, end: string): string {
	const from = css.indexOf(start);
	const to = css.indexOf(end, from + start.length);
	return css.slice(from, to);
}

describe('desk chrome', () => {
	const appCss = read('src/app.css');
	const layout = read('src/routes/+layout.svelte');
	const nav = read('src/lib/components/studio/StudioWorkspaceNav.svelte');
	const editor = read('src/lib/components/LetterEditor.svelte');
	const landing = read('src/routes/+page.svelte');

	it('keeps grain and the two washes on the landing only', () => {
		const flatBody = block(appCss, 'body {', 'body.atmosphere');
		expect(flatBody).toContain('background-color: var(--canvas)');
		expect(flatBody).toContain('background-image: none');
		expect(flatBody).not.toContain('radial-gradient');

		const landingBody = block(appCss, 'body.atmosphere {', 'h1,');
		expect(landingBody.match(/radial-gradient\(/g)).toHaveLength(4);
		expect(layout).toContain('class:atmosphere={isMarketing}');
		expect(layout).toContain('class:paper-grain={isMarketing}');
		expect(layout).not.toContain('class="paper-grain ');
	});

	it('keeps the header neutral and styles the rail and Browse drawer together', () => {
		expect(layout).toContain('border-b border-rule bg-surface');
		expect(layout).toContain('studio-rail sticky');
		expect(layout).not.toContain('backdrop-blur');
		expect(layout).not.toContain('bg-surface/90');
		expect(nav).not.toContain('border-inline-end: 1px solid var(--intro-rail-line)');
		expect(appCss).toMatch(/\.studio-header \{[^}]*border-bottom: 0;/s);
		expect(nav).toContain('background: var(--intro-rail)');
		expect(nav).toContain('aria-haspopup="dialog"');
		expect(nav).not.toContain('color-mix(in srgb, var(--surface)');
	});

	it('uses a text surface in the editor and leaves template samples on a sheet', () => {
		expect(editor).not.toContain('paper-sheet');
		expect(editor).not.toContain('aspect-ratio');
		expect(editor).toContain('class="letter-editor-surface"');
		const surface = block(editor, '.letter-editor-surface {', '}');
		expect(surface).toContain('background-color: var(--surface)');
		expect(surface).toContain('color: var(--ink)');
		expect(surface).toContain('border-radius: 0');
		expect(surface).toContain('box-shadow: none');
		expect(surface).not.toContain('radial-gradient');

		const desk = read('src/routes/app/applications/[id]/+page.svelte');
		expect(desk).not.toContain('paper-sheet');
		expect(desk).not.toContain('paper-sheet-frame');

		expect(read('src/lib/components/cv/TemplatePreview.svelte')).toContain('paper-sheet');
		expect(read('src/lib/components/cv/SampleCvDialog.svelte')).toContain('paper-sheet');
	});

	it('leaves the landing as one title, one support line, and one filled action', () => {
		expect(landing.match(/<h1\b/g)).toHaveLength(1);
		const hero = block(landing, 'class="flex flex-wrap items-center gap-3"', 'id="how"');
		const [configured, unconfigured] = hero.split('{:else}');
		for (const branch of [configured, unconfigured]) {
			expect(branch.match(/btn-primary/g)).toHaveLength(1);
			expect(branch.match(/btn-secondary/g)).toHaveLength(1);
		}
		expect(landing).not.toContain('powered by');
	});
});
