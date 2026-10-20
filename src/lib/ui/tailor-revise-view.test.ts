import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tailorConfirmCopy, tailorReviseCopy, TAILOR_REVISE_FIXTURES } from './tailor-revise-view';

const desk = readFileSync(
	resolve(import.meta.dirname, '../../routes/app/applications/[id]/+page.svelte'),
	'utf8'
);
const view = readFileSync(
	resolve(import.meta.dirname, '../components/TailorReviseView.svelte'),
	'utf8'
);
const editor = readFileSync(
	resolve(import.meta.dirname, '../components/LetterEditor.svelte'),
	'utf8'
);

describe('tailor-revise view copy', () => {
	it('keeps generate, cancel, and rewrite actions distinct in EN and PT', () => {
		const en = tailorReviseCopy('en');
		const pt = tailorReviseCopy('pt');
		expect(en.guideGenerate).toContain('Generate');
		expect(en.guideCancel).toContain('Cancel');
		expect(en.guideRewrite).toContain('not a chat');
		expect(pt.guideGenerate).toContain('Gerar');
		expect(pt.guideCancel).toContain('Cancelar');
		expect(pt.guideRewrite).toContain('Não é um chat');
		expect(en.rewrite).not.toBe(pt.rewrite);
		expect(tailorConfirmCopy('regenerate-cv', 'en').title).toContain('CV');
		expect(tailorConfirmCopy('regenerate-letter', 'pt').description).toContain('carta');
		expect(TAILOR_REVISE_FIXTURES.cvTemplates.length).toBeGreaterThan(1);
		expect(TAILOR_REVISE_FIXTURES.letterTemplates.length).toBeGreaterThan(1);
	});

	it('wires the M3 panel into the desk without a new route', () => {
		expect(desk).toContain('TailorReviseView');
		expect(desk).toContain('onGenerateCv={generateCv}');
		expect(desk).toContain('onGenerateLetter={generateLetter}');
		expect(desk).not.toContain('d.regenerateCvReason');
		expect(desk).not.toContain('d.regenerateLetterReason');
		expect(view).toContain('<Button');
		expect(view).toContain('<Dialog');
		expect(view).toContain('GenerationView');
		expect(view).toContain('data-tailor-guide');
		expect(editor).toContain('<Field');
		expect(editor).toContain('<Button');
		expect(editor).toContain('tailorReviseCopy');
	});
});
