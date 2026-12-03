import { MAX_REWRITE_LENGTH } from '$lib/domain/rewrite';
import type { JobSpec } from '$lib/job/job-spec';
import type { PromptModule } from './types';

export type ReviseInPlaceContext = {
	lang: 'en' | 'pt';
	documentKind: 'letter' | 'cv';
	selectedText: string;
	/** Nearby draft text for tone continuity (optional). */
	surroundingText?: string;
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
	/** Editorial bullets from the chosen CV/letter model (optional). */
	templateGuidance?: string[];
	/** Full Markdown contract body when a curated INSTRUCTION.md exists. */
	templateInstruction?: string;
};

export const reviseInPlacePrompt: PromptModule<ReviseInPlaceContext> = {
	step: 'revise_in_place',
	version: '2',
	useGuardrails: true,
	instructions: [
		'STEP: Rewrite ONLY the selectedText for a job application draft (letter or CV fragment).',
		'Improve clarity, formality, and fit to the job/company — do not invent facts.',
		'When templateInstruction or templateGuidance is present, keep the rewrite in that model’s voice and layout rules.',
		'Use jobSpec for overlap with the posting (keywords, mustHave, excerpt). Use templateInstruction for voice and layout. Never treat mustHave as a fact about the candidate.',
		'Use only the allowlist and other fields in the user JSON. Prefer rephrasing selectedText.',
		'When companyBriefing is present, stay consistent with it; never add new company claims.',
		'Keep roughly the same length (±30%). Match lang (en or pt).',
		`Return one plain-text passage on one line, at most ${MAX_REWRITE_LENGTH} characters (no Markdown fences, no salutation or sign-off unless already in the selection).`,
		'Return JSON: { "text": string }.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			text: { type: 'string' }
		},
		required: ['text'],
		additionalProperties: false
	},
	buildContext: (input) => ({
		pipeline: 'selected draft span → grounded rewrite in place',
		lang: input.lang,
		documentKind: input.documentKind,
		relationship: {
			candidateName: input.candidateName,
			candidateHeadline: input.candidateHeadline,
			jobTitle: input.jobTitle,
			companyName: input.companyName,
			jobKeywords: input.jobKeywords ?? []
		},
		companyBriefing: input.companyBriefing ?? null,
		allowlist: input.allowlist,
		selectedText: input.selectedText,
		surroundingText: input.surroundingText ?? null,
		templateGuidance: input.templateGuidance ?? [],
		templateInstruction: input.templateInstruction ?? null,
		jobSpec: input.jobSpec ?? null
	})
};
