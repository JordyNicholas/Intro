import { describe, expect, it } from 'vitest';
import { buildPrompt, listPromptSteps, CORE_GUARDRAILS } from './index';

describe('prompt factory', () => {
	it('registers every pipeline step', () => {
		expect(listPromptSteps().sort()).toEqual(
			[
				'connection_test',
				'extract_company',
				'extract_job',
				'ingest_linkedin_url',
				'ingest_paste',
				'ingest_pdf',
				'normalize_profile',
				'tailor_cv',
				'tailor_letter'
			].sort()
		);
	});

	it('composes guardrails + tailor_letter context from user data', () => {
		const built = buildPrompt('tailor_letter', {
			lang: 'en' as const,
			jobTitle: 'Engineer',
			companyName: 'Acme',
			allowlist: ['Acme', 'TypeScript'],
			draftParagraphs: ['I build reliable systems at Acme.']
		});
		expect(built.step).toBe('tailor_letter');
		expect(built.messages[0]?.role).toBe('system');
		expect(built.messages[0]?.content).toContain(CORE_GUARDRAILS.slice(0, 40));
		expect(built.messages[0]?.content).toMatch(/cover-letter/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			companyName: string;
			allowlist: string[];
		};
		expect(user.companyName).toBe('Acme');
		expect(user.allowlist).toContain('TypeScript');
		expect(built.schema.required).toContain('paragraphs');
	});

	it('composes tailor_cv with template + draft sections', () => {
		const built = buildPrompt('tailor_cv', {
			lang: 'en' as const,
			templateId: 'harvard-college',
			templateName: 'Harvard College',
			sectionOrder: ['education', 'experience'] as const,
			jobTitle: 'Engineer',
			companyName: 'Acme',
			allowlist: ['Acme'],
			headerLines: ['Jane Doe'],
			draftSections: [
				{ id: 'education' as const, heading: 'Education', body: 'Example University' },
				{ id: 'experience' as const, heading: 'Experience', body: '- Shipped APIs at Acme' }
			]
		});
		expect(built.step).toBe('tailor_cv');
		const user = JSON.parse(built.messages[1]!.content) as {
			templateId: string;
			draftSections: unknown[];
		};
		expect(user.templateId).toBe('harvard-college');
		expect(user.draftSections).toHaveLength(2);
	});

	it('skips core guardrails for connection_test', () => {
		const built = buildPrompt('connection_test', {});
		expect(built.messages[0]?.content).not.toContain('Never invent employers');
		expect(built.messages[0]?.content).toMatch(/JSON only/i);
	});

	it('builds ingest_pdf with truncated extracted text', () => {
		const built = buildPrompt('ingest_pdf', {
			fileName: 'cv.pdf',
			extractedText: 'Ada Lovelace\nMathematician',
			lang: 'en' as const
		});
		expect(built.step).toBe('ingest_pdf');
		const user = JSON.parse(built.messages[1]!.content) as { source: string; fileName: string };
		expect(user.source).toBe('pdf');
		expect(user.fileName).toBe('cv.pdf');
	});
});
