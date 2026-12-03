import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

function between(source: string, start: string, end: string): string {
	const from = source.indexOf(start);
	const to = source.indexOf(end, from + start.length);
	expect(from).toBeGreaterThanOrEqual(0);
	expect(to).toBeGreaterThan(from);
	return source.slice(from, to);
}

describe('application desk tasks', () => {
	const desk = read('src/routes/app/applications/[id]/+page.svelte');
	const css = read('src/app.css');

	it('keeps Generate off the page until the person continues', () => {
		expect(desk).not.toContain('Approve all');
		expect(desk).not.toContain('paper-sheet');
		expect(desk).toContain('aria-label={d.stepsAria}');
		expect(read('src/lib/ux/studio-copy.ts')).toContain('Application steps');
		expect(desk).not.toContain('aria-hidden');
		expect(desk.match(/<h1\b/g)).toHaveLength(1);

		const facts = between(desk, 'id="facts"', 'desk-panes__primary');
		expect(facts.match(/btn-primary/g)).toHaveLength(1);
		expect(facts).toContain('copy.continueToGenerate');
		expect(facts).toContain('copy.approveClaim');
		expect(facts).toContain('copy.rejectClaim');
		expect(facts).toContain('class="btn-outline"');
		expect(facts).toContain('btn-secondary');
		expect(facts).not.toContain('chip-btn-active');
		expect(facts).not.toContain('<details');

		const primaryAt = desk.indexOf('desk-panes__primary');
		expect(desk.slice(primaryAt - 40, primaryAt)).toContain('{#if advanced}');
		const primary = between(desk, 'desk-panes__primary', 'ui.backToStudio');
		expect(facts).toContain('{#if !advanced && !fitOnly}');
		expect(primary).toContain('TailorReviseView');
		expect(primary).toContain('id="edit-heading"');
		expect(primary).toContain('aria-labelledby="edit-heading"');
		expect(facts).toContain('aria-labelledby="facts-heading"');
		expect(read('src/lib/components/TailorReviseView.svelte')).toContain('id="action-error-cv"');
		expect(read('src/lib/components/TailorReviseView.svelte')).toContain(
			'id="action-error-letter"'
		);
		expect(read('src/lib/components/TailorReviseView.svelte')).toContain('id="generate-heading"');
		expect(read('src/lib/components/TailorReviseView.svelte')).toContain(
			'aria-labelledby="generate-heading"'
		);
	});

	it('leaves the empty editor without a second Generate', () => {
		const cvEmpty = between(desk, 'd.cvEmptyTitle', 'd.letterDraft');
		const letterEmpty = between(desk, 'd.letterEmptyTitle', 'ui.backToStudio');
		expect(cvEmpty).not.toContain('<button');
		expect(letterEmpty).not.toContain('<button');
		expect(desk).not.toContain('pane-columns');
	});

	it('uses one pane below 840px and a supporting pane from there up', () => {
		expect(css).toContain('@media (min-width: 840px)');
		expect(css).toContain('@media (max-width: 839px)');
		expect(css).toContain(".desk-panes[data-pane='draft'] .desk-panes__support");
		expect(css).toContain(".desk-panes[data-pane='facts'] .desk-panes__primary");
		expect(css).toContain('button.desk-switch');
		expect(css).toContain('margin-inline-start: auto');
		expect(css).toContain('.claim-actions');
		const actions = between(css, '.claim-actions {', '}');
		expect(actions).toContain('gap: 8px');
		expect(css).not.toContain('pane-columns');
	});

	it('uses one focused document before the ready drafts can share a row', () => {
		expect(desk).toContain('data-active-draft={dualOutputs ? activeDraft : undefined}');
		expect(desk).toContain(
			'class:draft-columns--ready={dualOutputs && Boolean(app.cvHtml && app.letterHtml)}'
		);
		const compact = between(css, '@media (width < 1100px)', '@media (min-width: 1100px)');
		expect(compact).toContain("[data-active-draft='cv'] #letter-draft-pane");
		expect(compact).toContain("[data-active-draft='letter'] #cv-draft-pane");
		const wide = between(css, '@media (min-width: 1100px)', '@media (min-width: 840px)');
		expect(wide).toContain('.draft-columns--ready');
		expect(wide).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
	});
});
