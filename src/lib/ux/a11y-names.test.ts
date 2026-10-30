import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { studioCopy } from './studio-copy';

const root = resolve(import.meta.dirname, '../../..');

function read(path: string): string {
	return readFileSync(resolve(root, path), 'utf8');
}

describe('U-F0-8 accessible names', () => {
	it('keeps English and Portuguese names for the editor and the busy bar', () => {
		const en = studioCopy('en').desk;
		const pt = studioCopy('pt').desk;
		expect(en.cvDraft).toBe('CV draft');
		expect(pt.cvDraft).toBe('Rascunho do CV');
		expect(en.letterDraft).toBe('Letter draft');
		expect(pt.letterDraft).toBe('Rascunho da carta');
		expect(en.generatingCv).toBe('Generating the CV…');
		expect(pt.generatingCv).toBe('Gerando o CV…');
		expect(en.generatingLetter).toBe('Generating the letter…');
		expect(pt.generatingLetter).toBe('Gerando a carta…');
		expect(en.generating).toBe('Generating…');
		expect(pt.generating).toBe('Gerando…');
	});

	it('puts those names on the TipTap field and the progressbar in the product desk', () => {
		const editor = read('src/lib/components/LetterEditor.svelte');
		expect(editor).toContain('ariaLabel: string');
		expect(editor).toContain("'aria-label': ariaLabel");
		expect(editor).toContain("editor.view.dom.setAttribute('aria-label', ariaLabel)");

		const bar = read('src/lib/components/BusyBar.svelte');
		expect(bar).toContain('aria-label={label}');
		expect(bar).toContain('aria-valuetext={label}');
		expect(bar).toContain('role="progressbar"');

		const desk = read('src/routes/app/applications/[id]/+page.svelte');
		expect(desk).toContain('ariaLabel={d.cvDraft}');
		expect(desk).toContain('ariaLabel={d.letterDraft}');
		expect(desk).toContain('label={d.generatingCv}');
		expect(desk).toContain('label={d.generatingLetter}');
		expect(desk).not.toContain('Generating the CV…');
		expect(desk).not.toContain('Generating the letter…');

		const specimen = read('src/lib/harness/HarnessSpecimen.svelte');
		expect(specimen).toContain('ariaLabel={copy.desk.letterDraft}');
		expect(specimen).toContain('label={copy.desk.generating}');
	});

	it('keeps TemplatePreview miniature headings on the short EN/PT labels', () => {
		expect(studioCopy('en').templates.previewSections.summary).toBe('Summary');
		expect(studioCopy('pt').templates.previewSections.summary).toBe('Resumo');
		expect(read('src/lib/components/cv/TemplatePreview.svelte')).toContain(
			'copy.templates.previewSections'
		);
	});
});
