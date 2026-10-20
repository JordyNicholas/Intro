import { CURATED_LETTER_TEMPLATES, type LetterTemplate } from '$lib/domain/letter-template';
import { CURATED_TEMPLATES, getTemplate, type CvTemplate } from '$lib/domain/template';
import type { NoticeItem } from '$lib/ux/notice';

/** Synthetic U-F0-7a / Q-F0-4 names — Jane Doe, Acme Cloud, no personal data. */
export const HARNESS_SAMPLE = {
	fullName: 'Jane Doe',
	email: 'jane@example.com',
	company: 'Acme Cloud',
	role: 'Platform Engineer'
} as const;

export function harnessCvTemplate(): CvTemplate {
	return getTemplate('harvard-college');
}

export function harnessBlankCvTemplate(): CvTemplate {
	return CURATED_TEMPLATES.find((tpl) => tpl.id === 'blank') ?? harnessCvTemplate();
}

export function harnessCvTemplates(): CvTemplate[] {
	return CURATED_TEMPLATES.filter((tpl) => tpl.kind === 'curated').slice(0, 3);
}

export function harnessLetterTemplate(): LetterTemplate {
	return CURATED_LETTER_TEMPLATES[0]!;
}

export function harnessLetterTemplates(): LetterTemplate[] {
	return CURATED_LETTER_TEMPLATES.slice(0, 3);
}

export function harnessLetterHtml(): string {
	return `<p>${HARNESS_SAMPLE.fullName} is applying to ${HARNESS_SAMPLE.company} for the ${HARNESS_SAMPLE.role} role. The work is TypeScript on a data platform at example.com.</p>`;
}

export function harnessNoticeOk(): NoticeItem[] {
	return [
		{
			id: 1,
			tone: 'ok',
			label: 'Saved',
			message: `${HARNESS_SAMPLE.fullName} profile kept for ${HARNESS_SAMPLE.company}.`
		}
	];
}

export function harnessNoticeFail(): NoticeItem[] {
	return [
		{
			id: 2,
			tone: 'fail',
			label: 'Issue',
			message: `Could not reach ${HARNESS_SAMPLE.company}. Paste the job text.`
		}
	];
}
