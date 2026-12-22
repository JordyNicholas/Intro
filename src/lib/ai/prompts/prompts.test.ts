import { describe, expect, it } from 'vitest';
import {
	buildPrompt,
	listPromptSteps,
	CORE_GUARDRAILS,
	PRODUCT_PREFACE,
	getPromptModule
} from './index';
import type { PromptStep } from './types';

const HEX_HASH = /^[0-9a-f]+$/;

/** Previous factory shape: messages + schema only (pre version/hash). */
function previousBuild(step: PromptStep, input: unknown) {
	const mod = getPromptModule(step);
	const context = mod.buildContext(input);
	const systemParts = [mod.useGuardrails ? CORE_GUARDRAILS : '', mod.instructions].filter(Boolean);
	return {
		step,
		messages: [
			{ role: 'system' as const, content: systemParts.join('\n\n') },
			{ role: 'user' as const, content: JSON.stringify(context) }
		],
		schema: mod.schema
	};
}

const STEP_FIXTURES: Record<PromptStep, unknown> = {
	connection_test: {},
	normalize_profile: {
		partialProfile: { identity: { fullName: 'Ada Lovelace' } },
		lang: 'en' as const
	},
	extract_job: {
		source: 'paste' as const,
		rawText: 'Acme is hiring an Engineer in Remote. TypeScript required.'
	},
	extract_job_spec: {
		source: 'paste' as const,
		rawText: 'Northwind Labs is hiring a Backend Engineer. Requirements: Java, Spring Boot.'
	},
	extract_company: {
		notes: 'Acme builds data platforms for mid-market SaaS.',
		jobCompanyName: 'Acme'
	},
	brief_company: {
		lang: 'en' as const,
		companyName: 'Acme',
		jobTitle: 'Engineer',
		approvedCompanyFacts: [
			{ ref: 'company_fact:1', claim: 'Acme builds reliable data platforms for mid-market SaaS.' }
		]
	},
	review_relevance: {
		requirement: { quote: 'TypeScript', priority: 'required' },
		candidates: [{ number: 1, role: 'Engineer', passage: 'Built TypeScript integrations.' }]
	},
	tailor_cv: {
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
	},
	tailor_letter: {
		lang: 'en' as const,
		templateId: 'harvard-mcs',
		templateName: 'Harvard MCS',
		templateGuidance: ['One page max; concise and factual — avoid flowery language (Harvard MCS).'],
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
	},
	revise_in_place: {
		lang: 'en' as const,
		documentKind: 'letter' as const,
		selectedText: 'I enjoy building reliable systems at Acme.',
		allowlist: ['Acme', 'TypeScript'],
		companyName: 'Acme',
		jobTitle: 'Engineer'
	}
};

describe('prompt factory', () => {
	it('registers every pipeline step', () => {
		expect(listPromptSteps().sort()).toEqual(
			[
				'brief_company',
				'connection_test',
				'extract_company',
				'extract_job',
				'extract_job_spec',
				'normalize_profile',
				'revise_in_place',
				'review_relevance',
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
			jobSpec: { keywords: string[]; mustHave: string[]; excerpt: string } | null;
		};
		expect(user.relationship.companyName).toBe('Acme');
		expect(user.companyBriefing.summary).toMatch(/Acme/);
		expect(user.allowlist).toContain('TypeScript');
		expect(user.templateId).toBe('harvard-mcs');
		expect(user.templateGuidance[0]).toMatch(/Harvard MCS/i);
		expect(user.templateInstruction).toBeNull();
		expect(user.jobSpec).toBeNull();
		expect(built.schema.anyOf).toEqual([
			{ required: ['paragraphs'] },
			{ required: ['proofOrder'] }
		]);
	});

	it('composes brief_company with a separate approved company fact namespace', () => {
		const built = buildPrompt('brief_company', {
			lang: 'en' as const,
			companyName: 'Acme',
			jobTitle: 'Engineer',
			approvedCompanyFacts: [
				{ ref: 'company_fact:1', claim: 'Acme builds reliable data platforms for mid-market SaaS.' }
			]
		});
		expect(built.step).toBe('brief_company');
		expect(built.messages[0]?.content).toContain(PRODUCT_PREFACE.slice(0, 40));
		expect(built.messages[0]?.content).toMatch(/company briefing/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			approvedCompanyFacts: { ref: string; claim: string }[];
		};
		expect(user.approvedCompanyFacts[0]).toEqual({
			ref: 'company_fact:1',
			claim: 'Acme builds reliable data platforms for mid-market SaaS.'
		});
		expect(built.schema.required).toEqual(['factRefs']);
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
		expect(built.messages[0]?.content).toMatch(/jobSpec/i);
		expect(built.messages[0]?.content).toMatch(
			/Never treat mustHave as a fact about the candidate/i
		);
		const user = JSON.parse(built.messages[1]!.content) as {
			templateId: string;
			draftSections: unknown[];
			relationship: { candidateName: string };
			companyBriefing: null;
			templateGuidance: string[];
			templateInstruction: string | null;
			jobSpec: { keywords: string[]; mustHave: string[]; excerpt: string } | null;
		};
		expect(user.templateId).toBe('harvard-college');
		expect(user.draftSections).toHaveLength(2);
		expect(user.relationship.candidateName).toBe('Jane Doe');
		expect(user.companyBriefing).toBeNull();
		expect(user.templateGuidance[0]).toMatch(/one-page/i);
		expect(user.templateInstruction).toBeNull();
		expect(user.jobSpec).toBeNull();
	});

	it('skips core guardrails for connection_test', () => {
		const built = buildPrompt('connection_test', {});
		expect(built.messages[0]?.content).not.toContain('Never invent employers');
		expect(built.messages[0]?.content).not.toContain(PRODUCT_PREFACE.slice(0, 30));
		expect(built.messages[0]?.content).toMatch(/\{"ok":true\}/);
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
		expect(built.messages[0]?.content).toMatch(/jobSpec/i);
		const user = JSON.parse(built.messages[1]!.content) as {
			selectedText: string;
			allowlist: string[];
			jobSpec: unknown;
		};
		expect(user.selectedText).toMatch(/Acme/);
		expect(user.allowlist).toContain('TypeScript');
		expect(user.jobSpec).toBeNull();
		expect(built.schema.required).toContain('text');
	});

	it('composes extract_job_spec as posting vocabulary, not candidate claims', () => {
		const built = buildPrompt('extract_job_spec', STEP_FIXTURES.extract_job_spec);
		expect(built.step).toBe('extract_job_spec');
		expect(built.messages[0]?.content).toMatch(/editable JobSpec/i);
		expect(built.messages[0]?.content).toMatch(/Never treat mustHave/i);
		expect(built.messages[0]?.content).toMatch(/not invent/i);
		const user = JSON.parse(built.messages[1]!.content) as { rawText: string };
		expect(user.rawText).toMatch(/Northwind Labs/);
		expect(built.schema.required).toEqual(['keywords', 'mustHave', 'excerpt']);
	});

	it('passes jobSpec beside templateInstruction on tailor and revise steps', () => {
		const jobSpec = {
			keywords: ['java', 'spring'],
			mustHave: ['Java', 'Spring Boot'],
			excerpt: 'Requirements: Java and Spring Boot.'
		};
		const cv = buildPrompt('tailor_cv', {
			lang: 'pt' as const,
			templateId: 'br-estrategico',
			templateName: 'Currículo Estratégico (BR)',
			sectionOrder: ['experience'] as const,
			templateInstruction: '## Voice / language\nFormal.',
			allowlist: ['PHP'],
			headerLines: ['Jane Doe'],
			draftSections: [{ id: 'experience' as const, heading: 'Experiência', body: 'PHP' }],
			jobSpec
		});
		expect(cv.messages[0]?.content).toMatch(/templateInstruction/i);
		expect(cv.messages[0]?.content).toMatch(/Never treat mustHave as a fact about the candidate/i);
		const cvUser = JSON.parse(cv.messages[1]!.content) as {
			templateInstruction: string;
			jobSpec: typeof jobSpec;
		};
		expect(cvUser.templateInstruction).toMatch(/## Voice \/ language/);
		expect(cvUser.jobSpec).toEqual(jobSpec);

		const letter = buildPrompt('tailor_letter', {
			lang: 'en' as const,
			templateId: 'harvard-mcs',
			templateName: 'Harvard MCS',
			templateGuidance: ['concise'],
			templateInstruction: '## Rules\n- avoid flowery language',
			length: 'standard' as const,
			slots: ['opening'],
			targetParagraphs: { min: 3, max: 5 },
			allowlist: ['Acme'],
			draftParagraphs: ['I am writing to apply for Engineer at Acme.'],
			jobSpec
		});
		const letterUser = JSON.parse(letter.messages[1]!.content) as {
			templateInstruction: string;
			jobSpec: typeof jobSpec;
		};
		expect(letterUser.templateInstruction).toMatch(/avoid flowery language/i);
		expect(letterUser.jobSpec.mustHave).toContain('Spring Boot');

		const revise = buildPrompt('revise_in_place', {
			lang: 'en' as const,
			documentKind: 'cv' as const,
			selectedText: 'Built APIs at Acme.',
			allowlist: ['Acme'],
			templateInstruction: '## Rules\n- one-page',
			jobSpec
		});
		const reviseUser = JSON.parse(revise.messages[1]!.content) as {
			templateInstruction: string;
			jobSpec: typeof jobSpec;
		};
		expect(reviseUser.templateInstruction).toMatch(/## Rules/);
		expect(reviseUser.jobSpec.excerpt).toMatch(/Spring Boot/);
	});

	it('returns a non-empty version and hex hash for every pipeline step', () => {
		for (const step of listPromptSteps()) {
			const built = buildPrompt(step, STEP_FIXTURES[step]);
			expect(built.version.length).toBeGreaterThan(0);
			expect(built.hash).toMatch(HEX_HASH);
			expect(built.hash.length).toBeGreaterThan(0);
		}
	});

	it('keeps messages and schema identical to the previous factory shape', () => {
		for (const step of listPromptSteps()) {
			const input = STEP_FIXTURES[step];
			const built = buildPrompt(step, input);
			const previous = previousBuild(step, input);
			expect(built.messages).toEqual(previous.messages);
			expect(built.schema).toEqual(previous.schema);
			expect(built.step).toBe(previous.step);
		}
	});

	it('is stable across two identical builds of the same step', () => {
		const first = buildPrompt('tailor_letter', STEP_FIXTURES.tailor_letter);
		const second = buildPrompt('tailor_letter', STEP_FIXTURES.tailor_letter);
		expect(first.hash).toMatch(HEX_HASH);
		expect(second.hash).toBe(first.hash);
		expect(second.version).toBe(first.version);
		expect(second.messages).toEqual(first.messages);
		expect(second.schema).toEqual(first.schema);
	});

	it('fingerprints every registered step with distinct hashes', () => {
		const hashes = listPromptSteps().map((step) => buildPrompt(step, STEP_FIXTURES[step]).hash);
		for (const hash of hashes) {
			expect(hash).toMatch(HEX_HASH);
		}
		expect(new Set(hashes).size).toBe(hashes.length);
	});
});
