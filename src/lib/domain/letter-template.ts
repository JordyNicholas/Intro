import * as v from 'valibot';

/**
 * Cover-letter models — lighter twin of CV templates.
 * Editorial `guidance` + slot order + length; no visual density/heading chrome.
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
	notes: v.string()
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

export const CURATED_LETTER_TEMPLATES: LetterTemplate[] = [
	{
		id: 'us-classic',
		name: 'US Classic',
		kind: 'curated',
		description:
			'Standard US formal letter: open for the role, proof from experience, skills fit, grounded why-company.',
		slots: ['opening', 'summary', 'proof', 'skills', 'why_company', 'education'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 4, max: 7 },
		defaultLang: 'en',
		guidance: [
			'Formal US professional tone — clear and confident, not hype.',
			'Open by naming the role and company; one short pitch if a summary exists.',
			'Proof paragraph: 2–3 concrete accomplishments from the draft only.',
			'Why-company must stay inside the company briefing / approved facts.',
			'Keep salutation and sign-off out of body paragraphs.'
		],
		source: {
			name: 'US career-service cover letter norms',
			org: 'Intro curated',
			notes: 'Inspired by common US MCS/CDC one-page formal structure.'
		}
	},
	{
		id: 'uk-traditional',
		name: 'UK Traditional',
		kind: 'curated',
		description:
			'Measured UK CV-letter style: formal address, education when relevant, less marketing language.',
		slots: ['opening', 'education', 'proof', 'skills', 'why_company', 'close_offer'],
		length: 'standard',
		salutationStyle: 'sir_madam',
		closeStyle: 'respectfully',
		targetParagraphs: { min: 4, max: 6 },
		defaultLang: 'en',
		guidance: [
			'UK traditional formality: measured wording; avoid US resume marketing phrases.',
			'Prefer “I wish to apply” / clear motivation over enthusiastic hype.',
			'Education may appear early when it strengthens fit; keep it factual and short.',
			'Close with a polite availability line — still no invented claims.',
			'Why-company only from briefing / approved facts.'
		],
		source: {
			name: 'Traditional covering letter guidance',
			org: 'Intro curated (UK careers-service style)',
			url: 'https://www.careers.ox.ac.uk/cvs',
			notes: 'Tone/structure inspired by public UK careers guidance — not an official template.'
		}
	},
	{
		id: 'br-formal',
		name: 'Carta Formal (BR)',
		kind: 'curated',
		description:
			'Carta formal BR: abertura objetiva, narrativa de trajetória, encaixe com a vaga e a empresa.',
		slots: ['opening', 'summary', 'proof', 'skills', 'why_company', 'close_offer'],
		length: 'standard',
		salutationStyle: 'hiring_team',
		closeStyle: 'sincerely',
		targetParagraphs: { min: 4, max: 7 },
		defaultLang: 'pt',
		guidance: [
			'Tom formal brasileiro: objetivo, profissional, sem clichês (“sou esforçado”, “busco desafios”).',
			'Abertura nomeia cargo e empresa; resumo como pitch curto de trajetória.',
			'Prova com realizações concretas do rascunho — não inventar métricas.',
			'Por que a empresa: só briefing / fatos aprovados.',
			'Fecho cordial com disponibilidade para conversa.'
		],
		source: {
			name: 'Carta de apresentação formal (BR)',
			org: 'Intro curated',
			notes: 'Aligned with Currículo Estratégico formality — letter counterpart.'
		}
	},
	{
		id: 'concise',
		name: 'Concise',
		kind: 'curated',
		description: 'Short formal letter or email body: open, one proof block, fit + why-company.',
		slots: ['opening', 'proof', 'skills', 'why_company'],
		length: 'concise',
		salutationStyle: 'hiring_team',
		closeStyle: 'regards',
		targetParagraphs: { min: 3, max: 4 },
		defaultLang: 'en',
		guidance: [
			'Keep to 3–4 short paragraphs — recruiters skim.',
			'Skip biography and long education; one tight proof block is enough.',
			'Every sentence should earn its place against the job keywords.',
			'Why-company: one grounded sentence from the briefing, not a paragraph of praise.'
		],
		source: {
			name: 'Concise application note',
			org: 'Intro curated',
			notes: 'For email wraps and short formal notes alongside a CV.'
		}
	}
];

export const DEFAULT_LETTER_TEMPLATE_ID = 'us-classic';

export const PREFERRED_LETTER_TEMPLATE_STORAGE_KEY = 'intro-preferred-letter-template-v1';

export function getLetterTemplate(id: string | undefined | null): LetterTemplate {
	return (
		CURATED_LETTER_TEMPLATES.find((t) => t.id === id) ??
		CURATED_LETTER_TEMPLATES.find((t) => t.id === DEFAULT_LETTER_TEMPLATE_ID)!
	);
}

export function listLetterTemplates(): LetterTemplate[] {
	return CURATED_LETTER_TEMPLATES;
}

export function letterSalutation(
	template: LetterTemplate,
	lang: 'en' | 'pt'
): string {
	if (lang === 'pt') {
		if (template.salutationStyle === 'sir_madam') return 'Prezados Senhores,';
		if (template.salutationStyle === 'plain') return 'Olá,';
		return 'Prezada equipe de seleção,';
	}
	if (template.salutationStyle === 'sir_madam') return 'Dear Sir or Madam,';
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
