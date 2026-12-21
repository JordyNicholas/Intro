import {
	LETTER_RESPONSE_MAX_PARAGRAPHS,
	LETTER_RESPONSE_MAX_PROOF_PICKS,
	LETTER_RESPONSE_MAX_PARAGRAPH_LENGTH
} from '$lib/letter/tailor-output';
import type { JobSpec } from '$lib/job/job-spec';
import type { PromptModule } from './types';

export type TailorLetterContext = {
	lang: 'en' | 'pt';
	templateId: string;
	templateName: string;
	/** Editorial writing rules from the chosen letter model. */
	templateGuidance: string[];
	/** Full Markdown contract body (templates/{letter}/<id>/v1/INSTRUCTION.md). */
	templateInstruction?: string;
	length: 'standard' | 'concise' | 'brief';
	slots: string[];
	targetParagraphs: { min: number; max: number };
	candidateName?: string;
	candidateHeadline?: string;
	jobTitle?: string;
	companyName?: string;
	jobKeywords?: string[];
	/** Derived posting overlap — beside templateInstruction; not a candidate allowlist. */
	jobSpec?: JobSpec;
	companyBriefing?: {
		summary: string;
		themes: string[];
		toneNotes?: string;
	};
	allowlist: string[];
	draftParagraphs: string[];
	proofMenu?: {
		limit: number;
		choices: Array<{ number: number; text: string; title?: string; company?: string }>;
	};
};

export const tailorLetterPrompt: PromptModule<TailorLetterContext> = {
	step: 'tailor_letter',
	version: '4',
	useGuardrails: true,
	instructions: [
		'STEP: Tailor a cover letter for this specific application.',
		'Relate the candidate (draft + allowlist), the job, and the company briefing into a coherent formal letter body.',
		'When templateInstruction is present, follow that Markdown contract (voice, layout rules, exemplars). templateGuidance is a short bullet fallback of the same rules.',
		'Use jobSpec for overlap with the posting (keywords, mustHave, excerpt). Use templateInstruction for voice and layout. Never treat mustHave as a fact about the candidate.',
		'Follow templateGuidance as editorial rules for this letter model (tone, length, emphasis) — still never invent facts.',
		'Respect targetParagraphs min/max and the spirit of the slot order (slots) — tighten, do not invent new sections of fact.',
		'Use companyBriefing only as orientation for “why this company.” Confirm any stated employer detail against the allowlist. Never use employer outcomes or metrics as applicant achievements.',
		'Never paste labeled metadata such as “Company: …”, “Role: …”, or “Location: …” into paragraphs — use the company name naturally in prose.',
		'Write the entire letter body in lang (en or pt) only — do not mix languages in one draft.',
		'Use formal professional wording. Prefer concrete overlap (skills, domain, themes) over generic enthusiasm.',
		'Keep salutation and sign-off out of the paragraphs array — body only.',
		'When proofMenu is present, prefer returning JSON { "proofOrder": number[] }: choose one or more offered numbers up to proofMenu.limit. The app renders the selected source passages. Do not combine or rewrite their facts.',
		'Without proofMenu, return JSON { "paragraphs": string[] }. Do not invent fields.',
		`Use no more than ${LETTER_RESPONSE_MAX_PARAGRAPHS} non-empty paragraphs, each up to ${LETTER_RESPONSE_MAX_PARAGRAPH_LENGTH} characters.`
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			paragraphs: { type: 'array', items: { type: 'string' } },
			proofOrder: {
				type: 'array',
				items: { type: 'integer' },
				maxItems: LETTER_RESPONSE_MAX_PROOF_PICKS
			}
		},
		anyOf: [{ required: ['paragraphs'] }, { required: ['proofOrder'] }],
		additionalProperties: false
	},
	buildContext: (input) => ({
		pipeline: 'profile + job + companyBriefing → tailored cover letter',
		lang: input.lang,
		templateId: input.templateId,
		templateName: input.templateName,
		templateGuidance: input.templateGuidance,
		templateInstruction: input.templateInstruction ?? null,
		jobSpec: input.jobSpec ?? null,
		length: input.length,
		slots: input.slots,
		targetParagraphs: input.targetParagraphs,
		relationship: {
			candidateName: input.candidateName,
			candidateHeadline: input.candidateHeadline,
			jobTitle: input.jobTitle,
			companyName: input.companyName,
			jobKeywords: input.jobKeywords ?? []
		},
		companyBriefing: input.companyBriefing ?? null,
		allowlist: input.allowlist,
		draftParagraphs: input.draftParagraphs,
		...(input.proofMenu ? { proofMenu: input.proofMenu } : {})
	})
};
