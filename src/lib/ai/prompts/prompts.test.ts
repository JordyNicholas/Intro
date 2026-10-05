import { describe, expect, it } from 'vitest';
import { buildPrompt, listPromptSteps, CORE_GUARDRAILS, PRODUCT_PREFACE } from './index';

describe('prompt factory', () => {
	it('registers every pipeline step', () => {
		expect(listPromptSteps().sort()).toEqual(
			[
				'brief_company',
				'connection_test',
				'extract_company',
				'extract_job',
				'normalize_profile',
				'revise_in_place',
				'tailor_cv',
				'tailor_letter'
			].sort()
		);
	});

	it('includes PRODUCT_PREFACE in factual guardrails', () => {
		expect(CORE_GUARDRAILS).toContain(PRODUCT_PREFACE);
		expect(PRODUCT_PREFACE).toMatch(/Intro/i);
		expect(PRODUCT_PREFACE).toMatch(/do not invent/i);
	});

	it('composes guardrails + tailor_letter context from user data', () => {
		const built = buildPrompt('tailor_letter', {
			lang: 'en' as const,
			templateId: 'harvard-mcs',
			templateName: 'Harvard MCS',
			templateGuidance: [
				'One page max; concise and factual — avoid flowery language (Harvard MCS).'
			],
			length: 'standard' as const,
			slots: ['opening', 'proof', 'why_company'],
			targetParagraphs: { min: 3, max: 5 },
			jobTitle: 'Engineer',
			companyName: 'Acme',
			allowlist: ['Acme', 'TypeScript'],
			draftParagraphs: ['I build reliable systems at Acme.'],
			companyBriefing: {
				summary: 'Acme builds data platforms for mid-market SaaS.',
				themes: ['platforms', 'SaaS']
			}
		});
		expect(built.step).toBe('tailor_letter');
		expect(built.messages[0]?.role).toBe('system');
		expect(built.messages[0]?.content).toContain(PRODUCT_PREFACE.slice(0, 40));
		expect(built.messages[0]?.content).toMatch(/ANTI-HALLUCINATION/i);
		expect(built.messages[0]?.content).toMatch(/cover letter/i);
		expect(built.messages[0]?.content).toMatch(/templateGuidance/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			relationship: { companyName: string };
			companyBriefing: { summary: string };
			allowlist: string[];
			templateId: string;
			templateGuidance: string[];
			templateInstruction: string | null;
		};
		expect(user.relationship.companyName).toBe('Acme');
		expect(user.companyBriefing.summary).toMatch(/Acme/);
		expect(user.allowlist).toContain('TypeScript');
		expect(user.templateId).toBe('harvard-mcs');
		expect(user.templateGuidance[0]).toMatch(/Harvard MCS/i);
		expect(user.templateInstruction).toBeNull();
		expect(built.schema.required).toContain('paragraphs');
	});

	it('composes brief_company with fact claims and pipeline hint', () => {
		const built = buildPrompt('brief_company', {
			lang: 'en' as const,
			companyName: 'Acme',
			jobTitle: 'Engineer',
			factClaims: ['Acme builds reliable data platforms for mid-market SaaS.'],
			allowlist: ['Acme', 'data platforms']
		});
		expect(built.step).toBe('brief_company');
		expect(built.messages[0]?.content).toContain(PRODUCT_PREFACE.slice(0, 40));
		expect(built.messages[0]?.content).toMatch(/company briefing/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			factClaims: string[];
			pipeline: string;
		};
		expect(user.factClaims[0]).toMatch(/Acme/);
		expect(user.pipeline).toMatch(/company briefing/i);
		expect(built.schema.required).toContain('summary');
		expect(built.schema.required).toContain('themes');
	});

	it('composes tailor_cv with template + draft sections + relationship', () => {
		const built = buildPrompt('tailor_cv', {
			lang: 'en' as const,
			templateId: 'harvard-college',
			templateName: 'Harvard College',
			sectionOrder: ['education', 'experience'] as const,
			templateGuidance: ['Target a tight one-page feel: short bullets, no fluff paragraphs.'],
			candidateName: 'Jane Doe',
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
		expect(built.messages[0]?.content).toMatch(/templateGuidance/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			templateId: string;
			draftSections: unknown[];
			relationship: { candidateName: string };
			companyBriefing: null;
			templateGuidance: string[];
			templateInstruction: string | null;
		};
		expect(user.templateId).toBe('harvard-college');
		expect(user.draftSections).toHaveLength(2);
		expect(user.relationship.candidateName).toBe('Jane Doe');
		expect(user.companyBriefing).toBeNull();
		expect(user.templateGuidance[0]).toMatch(/one-page/i);
		expect(user.templateInstruction).toBeNull();
	});

	it('skips core guardrails for connection_test', () => {
		const built = buildPrompt('connection_test', {});
		expect(built.messages[0]?.content).not.toContain('Never invent employers');
		expect(built.messages[0]?.content).not.toContain(PRODUCT_PREFACE.slice(0, 30));
		expect(built.messages[0]?.content).toMatch(/\{\"ok\":true\}/);
		expect(built.messages[0]?.content).toMatch(/connection probe/i);
	});

	it('builds normalize_profile with partial profile context', () => {
		const built = buildPrompt('normalize_profile', {
			partialProfile: { identity: { fullName: 'Ada Lovelace' } },
			lang: 'en' as const
		});
		expect(built.step).toBe('normalize_profile');
		const user = JSON.parse(built.messages[1]!.content) as {
			partialProfile: { identity: { fullName: string } };
		};
		expect(user.partialProfile.identity.fullName).toBe('Ada Lovelace');
	});

	it('composes revise_in_place with selected text and allowlist', () => {
		const built = buildPrompt('revise_in_place', {
			lang: 'en' as const,
			documentKind: 'letter' as const,
			selectedText: 'I enjoy building reliable systems at Acme.',
			allowlist: ['Acme', 'TypeScript'],
			companyName: 'Acme',
			jobTitle: 'Engineer'
		});
		expect(built.step).toBe('revise_in_place');
		expect(built.messages[0]?.content).toContain(PRODUCT_PREFACE.slice(0, 40));
		expect(built.messages[0]?.content).toMatch(/Rewrite ONLY/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			selectedText: string;
			allowlist: string[];
		};
		expect(user.selectedText).toMatch(/Acme/);
		expect(user.allowlist).toContain('TypeScript');
		expect(built.schema.required).toContain('text');
	});
});
