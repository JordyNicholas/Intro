import { describe, expect, it } from 'vitest';
import { createApplication, emptyJobTarget, parseApplicationRecord } from '$lib/domain/application';
import { getTemplate } from '$lib/domain/template';
import { recoverDraftLayouts } from './draft-layout';
import { layoutCvHtml, layoutLetterHtml, printShellHtml } from './pdf';

const application = createApplication({
	job: emptyJobTarget(),
	outputs: ['cv', 'letter'],
	templateId: 'br-estrategico',
	letterTemplateId: 'br-formal'
});

describe('saved draft layouts', () => {
	it('recovers both layouts from the saved template IDs when the editor already stripped the HTML', () => {
		const old = { ...application, cvHtml: '<p>CV edit</p>', letterHtml: '<p>Letter edit</p>' };
		const recovered = recoverDraftLayouts(old, getTemplate);
		expect(recovered.cvDraftLayout).toMatchObject({
			templateId: 'br-estrategico',
			density: 'balanced',
			headingStyle: 'ruled',
			layout: 'br-strategic'
		});
		expect(recovered.letterDraftLayout).toEqual({ templateId: 'br-formal', length: 'standard' });
		expect(recovered.cvHtml).toBe(old.cvHtml);
		expect(recovered.letterHtml).toBe(old.letterHtml);
		expect(recoverDraftLayouts(recovered, getTemplate)).toBe(recovered);
		expect(parseApplicationRecord(recovered)).toEqual(recovered);
	});

	it('uses the old generated wrapper when a picker already points to another model', () => {
		const old = {
			...application,
			cvHtml:
				'<div data-template-id="uploaded" data-cv-heading="accent" data-cv-density="air" data-cv-layout="uk-education"><p>Original CV</p></div>',
			letterHtml:
				'<div data-template-id="stanford-email" data-letter-length="brief"><p>Original letter</p></div>'
		};
		const recovered = recoverDraftLayouts(old, getTemplate);
		expect(recovered.cvDraftLayout).toEqual({
			templateId: 'uploaded',
			density: 'air',
			headingStyle: 'accent',
			layout: 'uk-education'
		});
		expect(recovered.letterDraftLayout).toEqual({
			templateId: 'stanford-email',
			length: 'brief'
		});
	});

	it('keeps the draft when a stored layout is malformed', () => {
		const parsed = parseApplicationRecord({
			...application,
			cvHtml: '<p>User draft</p>',
			cvDraftLayout: { templateId: 'br-estrategico', density: 'invalid' }
		});
		expect(parsed?.cvHtml).toBe('<p>User draft</p>');
		expect(parsed?.cvDraftLayout).toBeUndefined();
	});

	it('uses the frozen paper and heading rules in the shared PDF and print layout', async () => {
		const recovered = recoverDraftLayouts(
			{ ...application, cvHtml: '<h2>Experience</h2>', letterHtml: '<p>Letter edit</p>' },
			getTemplate
		);
		const cv = await layoutCvHtml(recovered.cvHtml!, undefined, recovered.cvDraftLayout);
		const letter = await layoutLetterHtml(
			recovered.letterHtml!,
			undefined,
			recovered.letterDraftLayout
		);
		expect(cv.pages[0]?.rules).toHaveLength(1);
		expect(cv.pageWidth).toBe(595.28);
		expect(letter.pageWidth).toBe(cv.pageWidth);
		expect(printShellHtml(cv, 'CV')).toContain('@page { size: A4');
		expect(printShellHtml(letter, 'Letter')).toContain('@page { size: A4');
	});
});
