import type { PromptModule } from './types';

/**
 * Intermediate artifact: a short company briefing from approved/proposed facts.
 * Downstream tailor_cv / tailor_letter consume this — they do not invent company story.
 */
export type BriefCompanyContext = {
	lang: 'en' | 'pt';
	companyName?: string;
	jobTitle?: string;
	/** Claims the model may use (proposed or approved — never rejected). */
	factClaims: string[];
	userNotes?: string;
	allowlist: string[];
};

export const briefCompanyPrompt: PromptModule<BriefCompanyContext> = {
	step: 'brief_company',
	version: '1',
	useGuardrails: true,
	instructions: [
		'STEP: Build a company briefing for a job application.',
		'This briefing will later help tailor the CV and cover letter — keep it factual and useful.',
		'Write a formal 2–4 sentence summary of what the company does / values, using ONLY the provided factClaims and notes.',
		'Extract 3–6 short themes (e.g. product focus, market, culture signals) that appear in the facts — do not invent themes.',
		'Optional toneNotes: one short line on how a candidate might address the company formally (still no new facts).',
		'Return JSON: { "summary": string, "themes": string[], "toneNotes"?: string }.'
	].join(' '),
	schema: {
		type: 'object',
		properties: {
			summary: { type: 'string' },
			themes: { type: 'array', items: { type: 'string' } },
			toneNotes: { type: 'string' }
		},
		required: ['summary', 'themes'],
		additionalProperties: false
	},
	buildContext: (input) => ({
		lang: input.lang,
		companyName: input.companyName,
		jobTitle: input.jobTitle,
		factClaims: input.factClaims,
		userNotes: input.userNotes,
		allowlist: input.allowlist,
		pipeline: 'profile + job + company facts → company briefing → tailored CV / cover letter'
	})
};
