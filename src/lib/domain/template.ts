import * as v from 'valibot';

export const CvSectionIdSchema = v.picklist([
	'summary',
	'experience',
	'education',
	'skills',
	'languages',
	'links',
	'leadership'
]);

export type CvSectionId = v.InferOutput<typeof CvSectionIdSchema>;

export const TemplateSourceSchema = v.object({
	name: v.string(),
	org: v.string(),
	url: v.string(),
	notes: v.string(),
	referenceFile: v.optional(v.string())
});

export type TemplateSource = v.InferOutput<typeof TemplateSourceSchema>;

export const TemplateSchema = v.object({
	id: v.string(),
	name: v.string(),
	kind: v.picklist(['curated', 'blank', 'uploaded']),
	description: v.string(),
	sections: v.array(CvSectionIdSchema),
	density: v.picklist(['air', 'balanced', 'compact']),
	headingStyle: v.picklist(['ruled', 'plain', 'accent']),
	/** Experience / skills rendering variant */
	layout: v.optional(v.picklist(['us-classic', 'uk-education', 'europass', 'br-strategic'])),
	defaultLang: v.optional(v.picklist(['en', 'pt'])),
	/**
	 * Editorial writing rules for this model — fed to tailor_cv (not visual chrome).
	 * Structure/order still comes from `sections` + draft shaping.
	 */
	guidance: v.optional(v.array(v.string())),
	source: v.optional(TemplateSourceSchema),
	/** Optional EN label overrides (PT falls back to built-in defaults). */
	sectionLabelsEn: v.optional(
		v.object({
			summary: v.optional(v.string()),
			experience: v.optional(v.string()),
			education: v.optional(v.string()),
			skills: v.optional(v.string()),
			languages: v.optional(v.string()),
			links: v.optional(v.string()),
			leadership: v.optional(v.string())
		})
	),
	sectionLabelsPt: v.optional(
		v.object({
			summary: v.optional(v.string()),
			experience: v.optional(v.string()),
			education: v.optional(v.string()),
			skills: v.optional(v.string()),
			languages: v.optional(v.string()),
			links: v.optional(v.string()),
			leadership: v.optional(v.string())
		})
	)
});

export type CvTemplate = v.InferOutput<typeof TemplateSchema>;

export const ALL_SECTIONS: CvSectionId[] = [
	'summary',
	'experience',
	'education',
	'skills',
	'languages',
	'links',
	'leadership'
];

/**
 * Curated models inspired by institutional CV / resume guidance + BR market.
 * Editorial Markdown contracts: templates/cv/<id>/v1/INSTRUCTION.md (see templates/SCHEMA.md).
 * See docs/models/README.md for copyright notes.
 */
export const CURATED_TEMPLATES: CvTemplate[] = [
	{
		id: 'harvard-college',
		name: 'Harvard College',
		kind: 'curated',
		description:
			'Education-first, then experience, optional leadership, skills — compact one-page bullets.',
		sections: ['education', 'experience', 'leadership', 'skills'],
		density: 'compact',
		headingStyle: 'ruled',
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'Target a tight one-page feel: short bullets, no fluff paragraphs.',
			'Lead with education; keep experience and leadership as concise accomplishment bullets.',
			'Prefer strong action verbs; omit soft self-praise and objective statements.',
			'Skills as a compact list — only skills present in the allowlist/draft.'
		],
		sectionLabelsEn: {
			leadership: 'Leadership & Involvement'
		},
		source: {
			name: 'Harvard College resume guidance (MCS)',
			org: 'Mignone Center for Career Success, Harvard FAS',
			url: 'https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/',
			notes:
				'Structure reference only. Harvard sample content is © Harvard — do not redistribute as product defaults.',
			referenceFile: 'docs/models/Harvard-College-CS-Resume-Example.pdf'
		}
	},
	{
		id: 'stanford-career',
		name: 'Stanford Career',
		kind: 'curated',
		description:
			'Name/contact header, optional objective, education, experience, skills — CDC-style order.',
		sections: ['summary', 'education', 'experience', 'skills'],
		density: 'balanced',
		headingStyle: 'plain',
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'If a summary/Objective section is present, keep it to 1–2 lines targeting this role — not a biography.',
			'Education before experience; clear role titles and employers from the draft only.',
			'Bullets should show outcomes where facts allow; do not invent metrics.',
			'Skills section: relevant technical and tools from the allowlist, not a dump of every word.'
		],
		sectionLabelsEn: {
			summary: 'Objective'
		},
		source: {
			name: 'Resume and Cover Letter Examples',
			org: 'Stanford Career Education',
			url: 'https://careered.stanford.edu/',
			notes: 'Section order inspired by Stanford career resume materials.',
			referenceFile: 'docs/models/Stanford-Resume-and-Cover-Letter-Examples.pdf'
		}
	},
	{
		id: 'oxford-traditional',
		name: 'Oxford Traditional',
		kind: 'curated',
		description:
			'UK traditional: education first, experience, positions of responsibility, skills — more whitespace.',
		sections: ['education', 'experience', 'leadership', 'skills', 'languages'],
		density: 'air',
		headingStyle: 'ruled',
		layout: 'uk-education',
		defaultLang: 'en',
		guidance: [
			'UK traditional CV tone: formal, measured, slightly more whitespace in wording (fewer packed bullets).',
			'Education-led; treat Positions of Responsibility as distinct from paid experience.',
			'Skills and Interests may include genuine interests from the draft — still no invention.',
			'Prefer “curriculum vitae” formality over US resume marketing language.'
		],
		sectionLabelsEn: {
			leadership: 'Positions of Responsibility',
			skills: 'Skills and Interests'
		},
		source: {
			name: 'Traditional CV examples',
			org: 'University of Oxford Careers Service',
			url: 'https://www.careers.ox.ac.uk/cvs',
			notes: 'Education-led UK layout from public Careers Service guidance.'
		}
	},
	{
		id: 'europass',
		name: 'Europass-inspired',
		kind: 'curated',
		description:
			'Work experience, education and training, then personal skills with languages prominent.',
		sections: ['experience', 'education', 'languages', 'skills', 'links'],
		density: 'balanced',
		headingStyle: 'accent',
		layout: 'europass',
		defaultLang: 'en',
		guidance: [
			'Work experience first, then education and training — clear chronological facts only.',
			'Languages are prominent: keep CEFR/levels if present in the draft; do not invent levels.',
			'Personal skills: group related competences when the draft allows; avoid vague soft-skill padding.',
			'Additional Information only for links/certifications already in the draft.'
		],
		sectionLabelsEn: {
			experience: 'Work Experience',
			education: 'Education and Training',
			languages: 'Language Skills',
			skills: 'Personal Skills',
			links: 'Additional Information'
		},
		source: {
			name: 'Europass CV instructions',
			org: 'European Union / Europass',
			url: 'https://europass.europa.eu/en/create-europass-cv',
			notes: 'Section order inspired by Europass — not an official Europass generator.',
			referenceFile: 'docs/models/Europass-CV-Instructions-EN.pdf'
		}
	},
	{
		id: 'br-estrategico',
		name: 'Currículo Estratégico (BR)',
		kind: 'curated',
		description:
			'Modelo BR: resumo-pitch, experiência com métricas (empresa → local → cargo), educação, habilidades por categoria.',
		sections: ['summary', 'experience', 'education', 'skills', 'languages'],
		density: 'balanced',
		headingStyle: 'ruled',
		layout: 'br-strategic',
		defaultLang: 'pt',
		guidance: [
			'Resumo: pitch curto (anos de experiência + foco/stack + maior conquista) — never “sou esforçado / busco oportunidade”.',
			'Experiência bullets: prefer Impacto = Ação + Tecnologia/Contexto + Métrica when those facts exist; do not invent metrics.',
			'Preserve empresa → local → cargo ordering in experience bodies when present in the draft.',
			'Habilidades: keep or tighten categorized lines (Linguagens, Frameworks, etc.); align emphasis to the job keywords.',
			'Educação: short; discipline keywords OK if junior and present in the draft — no long narrative if senior.'
		],
		sectionLabelsPt: {
			summary: 'Resumo',
			experience: 'Experiência',
			education: 'Educação',
			skills: 'Habilidades',
			languages: 'Idiomas'
		},
		sectionLabelsEn: {
			summary: 'Summary',
			experience: 'Experience',
			education: 'Education',
			skills: 'Skills',
			languages: 'Languages'
		},
		source: {
			name: 'Modelo de Currículo Estratégico',
			org: 'Brazilian recruiter-oriented template (public Google Doc)',
			url: 'https://docs.google.com/document/d/16YWtZncwzjhWPyFdQ3KCyoijns4F0KcD528PRNlDPjU/mobilebasic',
			notes:
				'Pitch summary; impact bullets (Ação + Tech + Métrica); categorized Habilidades. See docs/models/BR-Curriculo-Estrategico.md.',
			referenceFile: 'docs/models/BR-Curriculo-Estrategico-Modelo.txt'
		}
	},
	{
		id: 'yale-ocs',
		name: 'Yale OCS',
		kind: 'curated',
		description:
			'Yale OCS–style US resume: experience-led, then education and skills — clear accomplishment bullets.',
		sections: ['experience', 'education', 'skills', 'leadership'],
		density: 'balanced',
		headingStyle: 'ruled',
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'Experience first for most roles; education-first only when the draft is clearly early-career.',
			'Bullets: strong verbs + concrete outcomes from the allowlist — never invent metrics.',
			'Keep the page scannable; avoid dense paragraph blocks under experience.',
			'Skills as a focused list aligned to the job keywords present in the draft.'
		],
		sectionLabelsEn: {
			leadership: 'Leadership & Activities'
		},
		source: {
			name: 'Resume guidance',
			org: 'Yale Office of Career Strategy',
			url: 'https://ocs.yale.edu/',
			notes:
				'Experience-led US resume structure inspired by Yale OCS public career guidance — not Yale sample candidate text.'
		}
	},
	{
		id: 'blank',
		name: 'Blank',
		kind: 'blank',
		description: 'Start from an empty section order — build your own model.',
		sections: [],
		density: 'balanced',
		headingStyle: 'plain',
		layout: 'us-classic',
		defaultLang: 'en',
		guidance: [
			'Respect the user’s section order exactly.',
			'Keep formal professional wording; tighten for the job without inventing facts.'
		]
	}
];

export function getTemplate(id: string | undefined | null): CvTemplate {
	return CURATED_TEMPLATES.find((t) => t.id === id) ?? CURATED_TEMPLATES[0]!;
}

export const CUSTOM_TEMPLATE_STORAGE_KEY = 'intro-custom-template-v1';
export const PREFERRED_TEMPLATE_STORAGE_KEY = 'intro-preferred-template-v1';
export const UPLOADED_TEMPLATE_STORAGE_KEY = 'intro-uploaded-template-v1';
