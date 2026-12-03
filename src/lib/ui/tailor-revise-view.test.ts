import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GENERATION_FIXTURES } from './generation-view.fixtures';
import { TAILOR_REVISE_FIXTURES } from './tailor-revise-view.fixtures';
import { generationOwnsError, tailorConfirmCopy, tailorReviseCopy } from './tailor-revise-view';
import { studioCopy } from '$lib/ux/studio-copy';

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
const adapter = readFileSync(resolve(import.meta.dirname, './tailor-revise-view.ts'), 'utf8');
const field = readFileSync(resolve(import.meta.dirname, '../components/ui/Field.svelte'), 'utf8');

describe('tailor-revise view copy', () => {
	it('keeps generate, cancel, and rewrite actions distinct in EN and PT', () => {
		const en = tailorReviseCopy('en');
		const pt = tailorReviseCopy('pt');
		expect(en.guideGenerate).toContain('Generate');
		expect(en.guideCancel).toContain('Cancel');
		expect(en.guideRewrite).toContain('Clarify and Shorten');
		expect(pt.guideGenerate).toContain('Gerar');
		expect(pt.guideCancel).toContain('Cancelar');
		expect(pt.guideRewrite).toContain('Esclarecer e Encurtar');
		expect(en.clarify).not.toBe(pt.clarify);
		expect(en.shorten).not.toBe(pt.shorten);
		expect(en.clarify).not.toBe(en.shorten);
		expect(pt.clarify).not.toBe(pt.shorten);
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

	it('keeps fixtures out of the product adapter (K7)', () => {
		expect(adapter).not.toContain('TAILOR_REVISE_FIXTURES');
		expect(adapter).not.toContain('CURATED_TEMPLATES');
		expect(adapter).not.toContain('listLetterTemplates');
		expect(view).not.toContain('TAILOR_REVISE_FIXTURES');
		expect(desk).not.toContain('TAILOR_REVISE_FIXTURES');
	});

	it('lets GenerationView own running and failed status (K4)', () => {
		expect(generationOwnsError(null)).toBe(false);
		expect(generationOwnsError(GENERATION_FIXTURES.running)).toBe(true);
		expect(generationOwnsError(GENERATION_FIXTURES.rateLimited)).toBe(true);
		expect(generationOwnsError(GENERATION_FIXTURES.aborted)).toBe(true);
		expect(generationOwnsError(GENERATION_FIXTURES.okMarked)).toBe(false);
		expect(view).toContain('generationOwnsError(cvView)');
		expect(view).toContain('generationOwnsError(letterView)');
		expect(view).not.toContain('cvSlow');
		expect(view).not.toContain('letterSlow');
		expect(view).not.toContain('busyCv && cvSlow');
		expect(view).not.toContain('busyLetter && letterSlow');
		expect(desk).not.toContain('{cvSlow}');
		expect(desk).not.toContain('{letterSlow}');
	});

	it('keeps the selection Field readonly so it can take focus (K8)', () => {
		expect(editor).toContain('readonly');
		expect(editor).not.toMatch(/<Field[\s\S]*disabled/);
		expect(field).toContain('readonly?: boolean');
	});

	it('translates CV model-change notices (K9)', () => {
		expect(studioCopy('en').desk.cvModelUpdated).toContain('CV model updated');
		expect(studioCopy('pt').desk.cvModelUpdated).toContain('Modelo de CV atualizado');
		expect(studioCopy('pt').desk.letterModelUpdated).toContain('Modelo de carta atualizado');
		expect(desk).toContain('d.cvModelUpdated');
		expect(desk).toContain('d.letterModelUpdated');
		expect(desk).not.toContain('CV model updated. Regenerate the CV column');
	});

	it('resets cvView and letterView before a preflight or ok:false alert', () => {
		expect(desk).toContain('function reportGenerateError');
		expect(desk).toContain("if (scope === 'cv') cvView = null");
		expect(desk).toContain('letterView = null');
		expect(desk).toContain("reportGenerateError('cv', copy.importProfile");
		expect(desk).toContain("reportGenerateError('letter', copy.importProfile");
		expect(desk).toContain("reportGenerateError('cv', copy.finishReview");
		expect(desk).toContain("reportGenerateError('letter', copy.finishReview");
		expect(desk).toContain('function aiErrorMessage');
		expect(desk).toContain('isGenerationErrorCode(data.errorCode)');
		expect(desk).toContain('statusMessage(data.errorCode, studioLang.current)');
		expect(desk).toContain('deskFailure(fallback, data.message)');
		expect(desk).toContain("reportGenerateError('cv', aiErrorMessage(copy.cvFailed, data)");
		expect(desk).toContain('aiErrorMessage(copy.letterFailed, data)');
		expect(desk).not.toContain('openWait((slow)');
		expect(desk).toContain('letterWait = openWait()');
		expect(desk).toContain('cvWait = openWait()');
		expect(desk).not.toContain('let cvSlow');
		expect(desk).not.toContain('let letterSlow');
		expect(desk).toContain("viewFromOutcome({ aborted: true, step: 'tailor_cv' })");
		expect(desk).toContain("viewFromOutcome({ aborted: true, step: 'tailor_letter' })");
	});
});
