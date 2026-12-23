import { MAX_REWRITE_LENGTH, type RewriteAction } from '$lib/domain/rewrite';
import type { JobSpec } from '$lib/job/job-spec';
import type { PromptModule } from './types';

export type ReviseInPlaceContext = {
	lang: 'en' | 'pt';
	documentKind: 'letter' | 'cv';
	selectedText: string;
	action?: RewriteAction;
	/** Nearby draft text for tone continuity (optional). */
	surroundingText?: string;
	candidateName?: string;
	candidateHeadline?: string;
	jobTitle?: string;
	companyName?: string;
	jobKeywords?: string[];
	/** Supported terms already present in the selected CV passage. */
	retainTerms?: string[];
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
	version: '5',
	useGuardrails: true,
	instructions: [
		'STEP: Rewrite ONLY the selectedText for a job application draft (letter or CV fragment).',
		'Improve clarity, formality, and fit to the job/company — do not invent facts.',
		'When templateInstruction or templateGuidance is present, keep the rewrite in that model’s voice and layout rules.',
		'Use jobSpec for overlap with the posting (keywords, mustHave, excerpt). Use templateInstruction for voice and layout. Never treat mustHave as a fact about the candidate.',
		'Use only the allowlist and other fields in the user JSON. Prefer rephrasing selectedText.',
		'When companyBriefing is present, stay consistent with it; never add new company claims.',
		'Match lang (en or pt). Clarify makes the selection easier to read without adding any details.',
		'Shorten removes redundant wording, must return fewer characters, and must retain factual details, quantities, and attribution.',
		'For any CV edit, selectedText is the only candidate evidence. Do not borrow a different accomplishment, role, detail, organization or technology from the posting, other sections or nearby text. Keep every retainTerms phrase verbatim, with its original role, scope and outcome. Remove filler, not evidence.',
		'With the legacy rewrite action, keep roughly the same length (±30%).',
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
		action: input.action ?? 'rewrite',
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
		retainTerms: input.retainTerms ?? [],
		surroundingText: input.surroundingText ?? null,
		templateGuidance: input.templateGuidance ?? [],
		templateInstruction: input.templateInstruction ?? null,
		jobSpec: input.jobSpec ?? null
	})
};
