import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { declarationsForSelector } from './css-rules';

const root = resolve(import.meta.dirname, '../../..');

const appCss = readFileSync(resolve(root, 'src/app.css'), 'utf8');
const forced = readFileSync(resolve(root, 'src/lib/harness/forced-hover.css'), 'utf8');
function styleBlock(src: string): string {
	const match = src.match(/<style[^>]*>([\s\S]*?)<\/style>/);
	if (!match?.[1]) throw new Error('missing <style> block');
	return match[1];
}

const themeToggle = styleBlock(
	readFileSync(resolve(root, 'src/lib/components/studio/ThemeToggle.svelte'), 'utf8')
);
const studioNav = styleBlock(
	readFileSync(resolve(root, 'src/lib/components/studio/StudioNav.svelte'), 'utf8')
);
const templatePreview = styleBlock(
	readFileSync(resolve(root, 'src/lib/components/cv/TemplatePreview.svelte'), 'utf8')
);
const fieldInput = readFileSync(resolve(root, 'uno.config.ts'), 'utf8');
const matrix = readFileSync(resolve(root, 'src/lib/harness/matrix.ts'), 'utf8');

function pick(decls: Record<string, string>, props: string[]): Record<string, string> {
	return Object.fromEntries(props.map((prop) => [prop, decls[prop]]));
}

describe('harness forced hover parity', () => {
	it('matches app.css state-layer :hover (buttons, chips, ThemeToggle overlay)', () => {
		const pairs = [
			[
				'.btn-primary:hover:not(:disabled)::before',
				"[data-harness-state='hover'] .btn-primary:not(:disabled)::before"
			],
			[
				'.chip-btn:hover:not(:disabled)::before',
				"[data-harness-state='hover'] .chip-btn:not(:disabled)::before"
			],
			[
				'.chip-btn:hover:not(:disabled)::before',
				"[data-harness-state='hover'] .studio-lang button:not(:disabled)::before"
			],
			[
				'.theme-toggle:hover:not(:disabled)::before',
				"[data-harness-state='hover'] .theme-toggle:not(:disabled)::before"
			]
		] as const;
		for (const [real, forcedSel] of pairs) {
			expect(pick(declarationsForSelector(forced, forcedSel), ['opacity'])).toEqual(
				pick(declarationsForSelector(appCss, real), ['opacity'])
			);
		}
	});

	it('keeps the legacy navigation specimen hover text-only', () => {
		expect(
			declarationsForSelector(
				forced,
				"[data-harness-state='hover'][data-harness-component='studio-nav'] .studio-nav__link::before"
			).opacity
		).toBe('0');
	});

	it('matches component :hover for ThemeToggle, StudioNav, TemplatePreview', () => {
		expect(
			pick(declarationsForSelector(forced, "[data-harness-state='hover'] .theme-toggle"), [
				'color',
				'border-color'
			])
		).toEqual(
			pick(declarationsForSelector(themeToggle, '.theme-toggle:hover'), ['color', 'border-color'])
		);
		expect(
			pick(
				declarationsForSelector(
					forced,
					"[data-harness-state='hover'][data-harness-component='studio-nav'] .studio-nav__link"
				),
				['color']
			)
		).toEqual(pick(declarationsForSelector(studioNav, '.studio-nav__link:hover'), ['color']));
		expect(
			pick(
				declarationsForSelector(
					forced,
					"[data-harness-state='hover'] .template-preview--interactive"
				),
				['border-color', 'box-shadow']
			)
		).toEqual(
			pick(declarationsForSelector(templatePreview, '.template-preview--interactive:hover'), [
				'border-color',
				'box-shadow'
			])
		);
	});

	it('drops field-input hover because there is no real :hover', () => {
		expect(appCss).not.toMatch(/\.field-input:hover/);
		expect(fieldInput).not.toMatch(/field-input['"][\s\S]*?:hover/);
		expect(forced).not.toMatch(/field-input/);
		const fieldSpec = matrix.slice(
			matrix.indexOf("id: 'field-input'"),
			matrix.indexOf("id: 'chip-btn'")
		);
		expect(fieldSpec).not.toContain("'hover'");
	});
});
