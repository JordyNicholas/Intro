import type { Application } from '$lib/domain/application';
import type { CvDraftLayout, LetterDraftLayout } from '$lib/domain/draft-layout';
import { getLetterTemplate, type LetterTemplate } from '$lib/domain/letter-template';
import type { CvTemplate } from '$lib/domain/template';
import { headingStyleFromHtml, templateIdFromHtml } from './paper';

export function cvDensityFromHtml(html: string): CvDraftLayout['density'] | undefined {
	const value = html.match(/data-cv-density="([^"]+)"/)?.[1];
	if (value === 'compact' || value === 'balanced' || value === 'air') return value;
}

export function letterLengthFromHtml(html: string): LetterDraftLayout['length'] | undefined {
	const value = html.match(/data-letter-length="([^"]+)"/)?.[1];
	if (value === 'standard' || value === 'concise' || value === 'brief') return value;
	if (html.includes('doc-letter--concise')) return 'concise';
	if (html.includes('doc-letter--brief')) return 'brief';
}

export function captureCvDraftLayout(html: string, template: CvTemplate): CvDraftLayout {
	const variant = html.match(/data-cv-layout="([^"]+)"/)?.[1];
	const layout =
		variant === 'us-classic' ||
		variant === 'uk-education' ||
		variant === 'europass' ||
		variant === 'br-strategic'
			? variant
			: template.layout;
	return {
		templateId: templateIdFromHtml(html) ?? template.id,
		density: cvDensityFromHtml(html) ?? template.density,
		headingStyle: headingStyleFromHtml(html, template.headingStyle),
		layout
	};
}

export function captureLetterDraftLayout(
	html: string,
	template: LetterTemplate
): LetterDraftLayout {
	return {
		templateId: templateIdFromHtml(html) ?? template.id,
		length: letterLengthFromHtml(html) ?? template.length
	};
}

/** Migrate older drafts before the selected model can change or the editor rewrites their HTML. */
export function recoverDraftLayouts(
	app: Application,
	getCvTemplate: (id: string | undefined) => CvTemplate
): Application {
	let { cvDraftLayout, letterDraftLayout } = app;
	if (!cvDraftLayout && app.cvHtml) {
		cvDraftLayout = captureCvDraftLayout(
			app.cvHtml,
			getCvTemplate(templateIdFromHtml(app.cvHtml) ?? app.templateId)
		);
	}
	if (!letterDraftLayout && app.letterHtml) {
		letterDraftLayout = captureLetterDraftLayout(
			app.letterHtml,
			getLetterTemplate(templateIdFromHtml(app.letterHtml) ?? app.letterTemplateId)
		);
	}
	if (cvDraftLayout === app.cvDraftLayout && letterDraftLayout === app.letterDraftLayout)
		return app;
	return { ...app, cvDraftLayout, letterDraftLayout };
}
