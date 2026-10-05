import * as v from 'valibot';

/**
 * Cover-letter models — lighter twin of CV templates.
 * Editorial `guidance` + slot order + length; grounded in career-service references
 * (same institutional orbit as CV models where possible). See docs/models/letter-models.md
 * and templates/letter/<id>/v1/INSTRUCTION.md.
 */

export const LetterSlotSchema = v.picklist([
	'opening',
	'summary',
	'proof',
	'skills',
	'why_company',
	'education',
	'close_offer'
]);

export type LetterSlot = v.InferOutput<typeof LetterSlotSchema>;

export const LetterTemplateSourceSchema = v.object({
	name: v.string(),
	org: v.string(),
	url: v.optional(v.string()),
	notes: v.string(),
	referenceFile: v.optional(v.string())
});

export type LetterTemplateSource = v.InferOutput<typeof LetterTemplateSourceSchema>;

export const LetterTemplateSchema = v.object({
	id: v.string(),
	name: v.string(),
	kind: v.picklist(['curated']),
	description: v.string(),
	/** Body paragraph recipe (order matters). */
	slots: v.array(LetterSlotSchema),
	/** standard ≈ one page; concise ≈ half; brief ≈ short email. */
	length: v.picklist(['standard', 'concise', 'brief']),
	salutationStyle: v.picklist(['hiring_team', 'sir_madam', 'plain']),
	closeStyle: v.picklist(['sincerely', 'respectfully', 'regards']),
	targetParagraphs: v.object({
		min: v.number(),
		max: v.number()
	}),
	defaultLang: v.optional(v.picklist(['en', 'pt'])),
	/** Editorial writing rules — fed to tailor_letter. */
	guidance: v.array(v.string()),
	source: v.optional(LetterTemplateSourceSchema)
});

export type LetterTemplate = v.InferOutput<typeof LetterTemplateSchema>;

/**
 * Alias map for earlier Intro-only ids → reference-backed models.
 * Keeps saved applications / wizard drafts working after the remap.
 */
const LEGACY_LETTER_TEMPLATE_IDS: Record<string, string> = {
	'us-classic': 'harvard-mcs',
	concise: 'stanford-email'
};

export const CURATED_LETTER_TEMPLATES: LetterTemplate[] = [
	{
		id: 'harvard-mcs',
		name: 'Harvard MCS',
		kind: 'curated',
		description:
			'Harvard MCS-style formal letter: open for the role and fit, one–two proof examples (not a resume dump), close with interest and thanks.',
		slots: ['opening', 'why_company', 'proof', 'skills', 'close_offer'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 3, max: 5 },
		defaultLang: 'en',
		guidance: [
			'One page max; concise and factual — avoid flowery language (Harvard MCS).',
			'Opening: state why you are writing, name the position, and why this employer/role is a fit.',
			'Middle: one or two key examples that prove fit — do not reiterate the entire CV.',
			'Reference skills from the job description; connect them to credentials in the allowlist/draft only.',
			'Closing: reiterate interest, thank the reader, and invite further discussion.',
			'Prefer a named addressee when known; otherwise a hiring-team salutation is acceptable.'
		],
		source: {
			name: 'Harvard College / HES resumes & cover letters guidance',
			org: 'Mignone Center for Career Success, Harvard FAS',
			url: 'https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/',
			notes:
				'Structure reference: opening / middle proof / closing. Public MCS tips — not Harvard sample letter text. Companion to CV model harvard-college.',
			referenceFile: undefined
		}
	},
	{
		id: 'stanford-career',
		name: 'Stanford Career',
		kind: 'curated',
		description:
			'Stanford CDC three-paragraph letter: intent + intro, qualifications/match, plan of action — personalize to the employer.',
		slots: ['opening', 'summary', 'proof', 'skills', 'why_company', 'close_offer'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 3, max: 5 },
		defaultLang: 'en',
		guidance: [
			'Follow Stanford CDC’s three-part body: intent/intro → qualifications & match → plan of action.',
			'Opening: position applied for, brief self-intro, and interest in the organization/product when facts allow.',
			'Middle: highlights of greatest interest to the employer — create a “notion of fit”; use action verbs; be brief.',
			'Do not dump the resume; sell a few strong matches from the draft/allowlist only.',
			'Closing: propose discussion / follow-up; thank them for time and interest.',
			'Personalize to this employer — a swapped company name should not still read the same.'
		],
		source: {
			name: 'Resume and Cover Letter Examples (COVER LETTERS section)',
			org: 'Stanford Career Education / Career Center (CDC)',
			url: 'https://careered.stanford.edu/',
			notes:
				'Maps to local PDF cover-letter pages (opening / second / third paragraph + tips). Sample candidate text is © Stanford — structure only.',
			referenceFile: 'docs/models/Stanford-Resume-and-Cover-Letter-Examples.pdf'
		}
	},
	{
		id: 'oxford-traditional',
		name: 'Oxford Traditional',
		kind: 'curated',
		description:
			'Oxford Careers covering letter: introduction, why them, why you (3–5 evidenced skills), conclusion — Yours faithfully if unnamed.',
		slots: ['opening', 'why_company', 'education', 'proof', 'skills', 'close_offer'],
		length: 'standard',
		salutationStyle: 'sir_madam',
		closeStyle: 'respectfully',
		targetParagraphs: { min: 4, max: 6 },
		defaultLang: 'en',
		guidance: [
			'UK Careers style: professional, succinct — not an essay; ≤ one side of A4.',
			'Introduction: who you are and why you are writing (role + source if known).',
			'Why this job/organisation: specific interest from research — use company briefing / approved facts only.',
			'Why you: ~3–5 relevant skills with evidence matched to the person-spec; state the match explicitly.',
			'Do not repeat the whole CV; give evidence for claims; avoid starting every sentence with “I”.',
			'Conclusion: reiterate desire to join; “Yours faithfully” when there is no named contact.'
		],
		source: {
			name: 'Cover letters',
			org: 'University of Oxford Careers Service',
			url: 'https://www.careers.ox.ac.uk/cover-letters',
			notes:
				'Public Careers Service structure (introduction / why them / why you / conclusion). Companion to CV model oxford-traditional.'
		}
	},
	{
		id: 'br-formal',
		name: 'Carta Formal (BR)',
		kind: 'curated',
		description:
			'Carta BR em ~4 parágrafos: abertura, match com a vaga, proposta de valor, CTA — alinhada ao Currículo Estratégico.',
		slots: ['opening', 'summary', 'skills', 'proof', 'why_company', 'close_offer'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 4, max: 5 },
		defaultLang: 'pt',
		guidance: [
			'Estrutura de ~4 parágrafos (abertura → match com a vaga → proposta de valor → CTA), cerca de meia a uma página.',
			'Abertura: nomeie cargo e empresa; apresente trajetória em uma frase objetiva.',
			'Match: amarre 2–3 palavras-chave da vaga a fatos concretos do rascunho — sem listar soft skills genéricos.',
			'Proposta de valor: uma realização com impacto quando a métrica existir no allowlist; nunca inventar números.',
			'Evite clichês (“sou dinâmico”, “busco desafios”, “sou esforçado”).',
			'Fecho: disponibilidade para conversa; Atenciosamente.'
		],
		source: {
			name: 'Carta de apresentação — estrutura em 4 partes (BR mercado)',
			org: 'Intro mapping + BR market guidance',
			url: 'https://www.prepara.cv/blog/carta-de-apresentacao',
			notes:
				'Four-part BR carta anatomy (abertura / conexão / proposta de valor / CTA). Tone paired with docs/models/BR-Curriculo-Estrategico.md. Also consistent with common ATS-oriented BR templates (e.g. cvaudit.com.br).'
		}
	},
	{
		id: 'stanford-email',
		name: 'Stanford Email',
		kind: 'curated',
		description:
			'Stanford CDC “cover letters online”: ~half the length of a paper letter — how you found the role, what you offer, a few keywords.',
		slots: ['opening', 'proof', 'skills', 'why_company'],
		length: 'concise',
		salutationStyle: 'hiring_team',
		closeStyle: 'regards',
		targetParagraphs: { min: 3, max: 4 },
		defaultLang: 'en',
		guidance: [
			'Online/email body ≈ half a paper letter — be succinct (Stanford CDC Cover Letters Online).',
			'Mention how you found the position, what you are looking for, and what you offer.',
			'Include a few role keywords only when they appear in the allowlist/draft.',
			'Skip long education narratives; one tight proof block is enough.',
			'Why-company: one grounded sentence from the briefing, not a paragraph of praise.'
		],
		source: {
			name: 'Cover Letters Online (within Resume and Cover Letter Examples)',
			org: 'Stanford Career Education / Career Center (CDC)',
			url: 'https://careered.stanford.edu/',
			notes:
				'CDC tip: online letters about half the length of a regular cover letter. Local PDF reference.',
			referenceFile: 'docs/models/Stanford-Resume-and-Cover-Letter-Examples.pdf'
		}
	},
	{
		id: 'europass-motivation',
		name: 'Europass Motivation',
		kind: 'curated',
		description:
			'Europass-style motivation letter: why this role, skills and proof, then a clear close — companion to the Europass CV.',
		slots: ['opening', 'why_company', 'skills', 'proof', 'close_offer'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 3, max: 5 },
		defaultLang: 'en',
		guidance: [
			'Motivation letter tone: formal EU/Europass — clear purpose, no hype.',
			'Opening: name the role and organisation; state why you are applying in one grounded sentence.',
			'Why-company: use only approved briefing / facts — never invent culture or metrics.',
			'Skills and proof: relate allowlisted experience to the vacancy; prefer two concrete examples over a CV dump.',
			'Closing: availability and thanks; keep salutation/sign-off styles consistent with the template.'
		],
		source: {
			name: 'Europass / create a cover letter (motivation letter) guidance',
			org: 'European Union / Europass',
			url: 'https://europass.europa.eu/en',
			notes:
				'Companion to CV model europass. Structure inspired by Europass motivation-letter guidance — not an official generator.'
		}
	}
];

export const DEFAULT_LETTER_TEMPLATE_ID = 'harvard-mcs';

export const PREFERRED_LETTER_TEMPLATE_STORAGE_KEY = 'intro-preferred-letter-template-v1';

export function resolveLetterTemplateId(id: string | undefined | null): string {
	if (!id) return DEFAULT_LETTER_TEMPLATE_ID;
	return LEGACY_LETTER_TEMPLATE_IDS[id] ?? id;
}

export function getLetterTemplate(id: string | undefined | null): LetterTemplate {
	const resolved = resolveLetterTemplateId(id);
	return (
		CURATED_LETTER_TEMPLATES.find((t) => t.id === resolved) ??
		CURATED_LETTER_TEMPLATES.find((t) => t.id === DEFAULT_LETTER_TEMPLATE_ID)!
	);
}

export function listLetterTemplates(): LetterTemplate[] {
	return CURATED_LETTER_TEMPLATES;
}

export function letterSalutation(template: LetterTemplate, lang: 'en' | 'pt'): string {
	if (lang === 'pt') {
		if (template.salutationStyle === 'sir_madam') return 'Prezados Senhores,';
		if (template.salutationStyle === 'plain') return 'Olá,';
		return 'Prezada equipe de seleção,';
	}
	if (template.salutationStyle === 'sir_madam') {
		// Oxford: Dear Sir or Madam when unnamed; samples also use Dear Recruitment Manager
		return 'Dear Sir or Madam,';
	}
	if (template.salutationStyle === 'plain') return 'Hello,';
	return 'Dear Hiring Team,';
}

export function letterClose(template: LetterTemplate, lang: 'en' | 'pt'): string {
	if (lang === 'pt') {
		if (template.closeStyle === 'respectfully') return 'Respeitosamente,';
		if (template.closeStyle === 'regards') return 'Atenciosamente,';
		return 'Atenciosamente,';
	}
	if (template.closeStyle === 'respectfully') return 'Yours faithfully,';
	if (template.closeStyle === 'regards') return 'Kind regards,';
	return 'Sincerely,';
}
