import { describe, expect, it } from 'vitest';
import {
	assembleLetterHtml,
	cvDensityStyle,
	cvHeadingHtml,
	documentPrintCss,
	letterLengthStyle
} from './doc-chrome';
import { buildLetterDeterministic } from '$lib/letter/build';
import { buildCvHtml } from '$lib/cv/build';
import { getTemplate } from '$lib/domain/template';
import type { Profile } from '$lib/domain/profile';
import type { JobTarget } from '$lib/domain/application';

const profile: Profile = {
	id: 'p1',
	updatedAt: new Date().toISOString(),
	identity: {
		fullName: 'Jordan Example',
		email: 'jordan@example.com',
		headline: 'Platform Engineer',
		location: 'Boston, MA'
	},
	summary: 'I build reliable data platforms on AWS.',
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2022',
			end: 'Present',
			bullets: ['Led PostgreSQL upgrade on Aurora']
		}
	],
	education: [],
	skills: ['TypeScript'],
	languages: [],
	links: [],
	rawSources: [],
	needsUserInput: []
};

const job: JobTarget = {
	source: 'paste',
	rawText: 'Role',
	companyName: 'Northwind',
	jobTitle: 'Engineer',
	keywords: ['typescript']
};

describe('doc chrome from models', () => {
	it('varies letter rhythm by length', () => {
		expect(letterLengthStyle('brief').typography.body).toBeLessThan(
			letterLengthStyle('standard').typography.body
		);
		expect(letterLengthStyle('concise').typography.afterBody).toBeLessThan(
			letterLengthStyle('standard').typography.afterBody
		);
	});

	it('varies CV rhythm by density', () => {
		expect(cvDensityStyle('compact').pdf.body).toBeLessThan(cvDensityStyle('air').pdf.body);
	});

	it('emits heading classes from headingStyle', () => {
		expect(cvHeadingHtml('Skills', 'ruled', (s) => s)).toContain('doc-h--ruled');
		expect(cvHeadingHtml('Skills', 'accent', (s) => s)).toContain('doc-h--accent');
		expect(cvHeadingHtml('Skills', 'plain', (s) => s)).toContain('doc-h--plain');
	});

	it('assembleLetterHtml wraps model length class', () => {
		const html = assembleLetterHtml({
			length: 'brief',
			headerLines: ['Ada Lovelace', 'ada@example.com'],
			salutation: 'Dear Hiring Team,',
			paragraphs: ['I am writing to apply.'],
			close: 'Sincerely,',
			signName: 'Ada Lovelace'
		});
		expect(html).toContain('doc-letter--brief');
		expect(html).toContain('data-letter-length="brief"');
		expect(html).toContain('doc-name');
		expect(html).toContain('doc-salutation');
		expect(html).toContain('doc-close');
	});

	it('deterministic letter HTML derives chrome from letter model length', () => {
		const standard = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'harvard-mcs'
		});
		const brief = buildLetterDeterministic({
			profile,
			job,
			approvedFacts: [],
			lang: 'en',
			templateId: 'stanford-email'
		});
		expect(standard.html).toContain('doc-letter--standard');
		expect(brief.html).toMatch(/doc-letter--(brief|concise)/);
		expect(documentPrintCss()).toContain('doc-letter--standard');
	});

	it('CV HTML derives density/heading/layout from template', () => {
		const html = buildCvHtml({
			profile,
			template: getTemplate('harvard-college'),
			lang: 'en'
		});
		expect(html).toContain('doc-cv--compact');
		expect(html).toContain('doc-cv--heading-ruled');
		expect(html).toContain('doc-cv--layout-us-classic');
		expect(html).toContain('doc-name');
		expect(html).toContain('doc-h--ruled');
	});
});
