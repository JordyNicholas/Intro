import type { ApplicationJobSpec, CompanyFact, JobTarget } from '$lib/domain/application';
import type { LetterTemplate } from '$lib/domain/letter-template';
import { getLetterTemplate, letterClose, letterSalutation } from '$lib/domain/letter-template';
import type { Profile } from '$lib/domain/profile';
import { allowlistFromProfileJobFacts } from '$lib/ai/allowlist';
import { contentHasTerm } from '$lib/cv/tailor-schema';
import { assembleLetterHtml } from '$lib/export/doc-chrome';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import { jobWithUrlHints } from '$lib/job/job-url';
import type { JobSpec } from '$lib/job/job-spec';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { sanitizeBullets } from '$lib/text/bullets';
import { clipAtWord } from '$lib/text/clip';
import { narrativeClaims } from '$lib/text/claims';

export type LetterLang = 'en' | 'pt';

export type LetterBuildInput = {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
	jobSpec?: ApplicationJobSpec | JobSpec | null;
	lang: LetterLang;
	/** Cover-letter model — defaults to US Classic. */
	template?: LetterTemplate | null;
	templateId?: string;
};

export type BuiltLetter = {
	html: string;
	plainText: string;
	paragraphs: string[];
	templateId: string;
	/** Set when the opening cannot name a real job title. Do not export that letter. */
	blockedReason?: 'missing_job_title';
};

function clean(s: string | undefined): string {
	return (s ?? '').trim().replace(/\s+/g, ' ');
}

function asSentence(value: string): string {
	const t = clean(value);
	if (!t) return '';
	return /[.!?…]$/.test(t) ? t : `${t}.`;
}

function candidateFallback(lang: LetterLang): string {
	return lang === 'pt' ? 'Candidato' : 'Candidate';
}

function pickBullets(profile: Profile, limit = 4): string[] {
	const fromJobs = profile.experience
		.flatMap((e) => e.bullets.map((b) => clean(b)))
		.filter(Boolean);
	return fromJobs.slice(0, limit);
}

function experienceLine(profile: Profile, lang: LetterLang): string {
	const top = profile.experience[0];
	if (!top) {
		return lang === 'en'
			? 'My recent work is detailed in the attached CV.'
			: 'Meu trabalho recente está detalhado no CV em anexo.';
	}
	const title = clean(top.title) || (lang === 'en' ? 'engineer' : 'profissional');
	const company = clean(top.company);
	const when = [clean(top.start), clean(top.end)].filter(Boolean).join(' – ');
	if (lang === 'en') {
		return company
			? `Most recently I have worked as ${title} at ${company}${when ? ` (${when})` : ''}.`
			: `Most recently I have worked as ${title}${when ? ` (${when})` : ''}.`;
	}
	return company
		? `Atuo mais recentemente como ${title} em ${company}${when ? ` (${when})` : ''}.`
		: `Atuo mais recentemente como ${title}${when ? ` (${when})` : ''}.`;
}

/** One grounded sentence. Never a mid-word slice and never a skills inventory. */
function whyCompany(facts: CompanyFact[], company: string, lang: LetterLang): string {
	const claim = narrativeClaims(facts.map((f) => f.claim))[0];
	if (claim) {
		const sentence = claim.split(/(?<=[.!?])\s+/)[0] ?? claim;
		const short = clipAtWord(sentence, 220);
		if (lang === 'en') {
			return company ? `What draws me to ${company}: ${asSentence(short)}` : asSentence(short);
		}
		return company ? `O que me atrai em ${company}: ${asSentence(short)}` : asSentence(short);
	}
	if (lang === 'en') {
		return company
			? `I am interested in contributing at ${company} and would welcome a conversation.`
			: 'I would welcome a conversation about how I can contribute.';
	}
	return company
		? `Tenho interesse em contribuir em ${company} e fico à disposição para conversar.`
		: 'Fico à disposição para conversar sobre como posso contribuir.';
}

/** Third-person CV verbs pasted into a letter read as a bullet wall. */
function isThirdPersonBullet(bullet: string): boolean {
	return /^(desenvolveu|criou|ministrou|implementou|arquitetou|gerenciou|realizou|participou|coordenou|liderou|foi responsável|she |he )\b/i.test(
		bullet.trim()
	);
}

function proofSentences(profile: Profile, lang: LetterLang, bulletLimit: number): string[] {
	const lead = experienceLine(profile, lang);
	if (bulletLimit <= 0) return [lead];
	const bullets = pickBullets(profile, 6)
		.filter((b) => !isThirdPersonBullet(b))
		.slice(0, Math.min(bulletLimit, 2))
		.map(asSentence);
	return [lead, ...bullets];
}

function proofParagraph(profile: Profile, lang: LetterLang, bulletLimit: number): string {
	return proofSentences(profile, lang, bulletLimit).join(' ');
}

const PT_ACTION_VERBS = new Map(
	Object.entries({
		acompanhou: 'acompanhei',
		aumentou: 'aumentei',
		consolidou: 'consolidei',
		coordenou: 'coordenei',
		criou: 'criei',
		desenvolveu: 'desenvolvi',
		elaborou: 'elaborei',
		entregou: 'entreguei',
		implementou: 'implementei',
		liderou: 'liderei',
		montou: 'montei',
		organizou: 'organizei',
		reduziu: 'reduzi',
		revisou: 'revisei'
	})
);
const PT_FIRST_PERSON_VERBS = new Set(PT_ACTION_VERBS.values());

function ptAccomplishment(bullet: string, company: string): string {
	// Convert only recognized opening verbs. Keep the statement and its quantities intact.
	const match = /^(?:eu\s+)?(\p{L}+)\s+(.+)$/iu.exec(bullet);
	if (!match || bullet.length > 210) return '';
	const verb = match[1]!.toLowerCase();
	const firstPerson = PT_ACTION_VERBS.get(verb) ?? (PT_FIRST_PERSON_VERBS.has(verb) ? verb : '');
	if (!firstPerson) return '';
	const sentence = `${firstPerson} ${match[2]}`;
	return asSentence(
		company ? `Em ${company}, ${sentence}` : sentence[0]!.toUpperCase() + sentence.slice(1)
	);
}

function brazilianProof(profile: Profile, jobSpec: JobSpec): string {
	const evidence = profile.experience.flatMap((experience) => {
		// Profile bullets are already individual fields. Clean each without merging adjacent evidence.
		const scored = experience.bullets
			.flatMap((bullet) => sanitizeBullets([bullet]))
			.map((raw) => {
				const bullet = clean(raw);
				return {
					bullet,
					required: jobSpec.mustHave.filter((term) => contentHasTerm(bullet, term)).length,
					keywords: jobSpec.keywords.filter((term) => contentHasTerm(bullet, term)).length,
					measured: /\b\d+(?:[.,]\d+)?\s*%/.test(bullet)
				};
			});
		if (!scored.some(({ required, keywords }) => required || keywords)) return [];
		return scored.map((entry) => ({
			...entry,
			text: ptAccomplishment(entry.bullet, clean(experience.company))
		}));
	});
	const [closestMatch, ...remaining] = evidence
		.filter(({ text }) => text)
		.sort(
			(a, b) =>
				b.required - a.required ||
				b.keywords - a.keywords ||
				Number(b.measured) - Number(a.measured)
		);
	if (!closestMatch) return '';
	const alternatives = remaining.filter(({ text }) => text !== closestMatch.text);
	const second = alternatives.find(({ measured }) => measured) ?? alternatives[0];
	return joinParts(closestMatch.text, second?.text ?? '');
}

function cleanSkillTokens(skills: string[]): string[] {
	const tokens: string[] = [];
	for (const raw of skills) {
		const labeled = raw.match(/^([^:]{2,40}):\s*(.+)$/);
		const values = labeled ? labeled[2]! : raw;
		if (!labeled && /^(tecnologias|habilidades|skills|ferramentas)\b/i.test(raw)) continue;
		for (const part of values.split(/[,;]/)) {
			const token = part.trim();
			if (token.length < 2 || token.length > 32) continue;
			if (/^(tecnologias|habilidades|skills)$/i.test(token)) continue;
			tokens.push(token);
			if (tokens.length >= 3) return tokens;
		}
	}
	return tokens;
}

/** Match paragraph: a sentence, not “skills I can bring include …”. */
function matchSentence(profile: Profile, role: string, lang: LetterLang): string {
	const tokens = cleanSkillTokens(profile.skills);
	if (!tokens.length) return '';
	const list =
		tokens.length === 1
			? tokens[0]!
			: lang === 'pt'
				? `${tokens.slice(0, -1).join(', ')} e ${tokens.at(-1)}`
				: `${tokens.slice(0, -1).join(', ')} and ${tokens.at(-1)}`;
	if (lang === 'pt') {
		return `A vaga de ${role} se conecta ao trabalho que já faço com ${list}.`;
	}
	return `The ${role} role lines up with work I already do with ${list}.`;
}

/**
 * Letter summary must not dump a third-person résumé blurb.
 * Keep only short, first-person-friendly lines; otherwise omit (CV holds the pitch).
 */
function summaryForLetter(profile: Profile, lang: LetterLang): string {
	const summary = clean(profile.summary);
	if (!summary) return '';
	if (summary.length > 220) return '';
	// Third-person / CV-pitch openings are poor in a letter body.
	if (
		/^(builds|develops|engenheiro|engenheira|profissional|software engineer|platform engineer)\b/i.test(
			summary
		) &&
		!/^(i |i'm |i’ve |i've |eu |sou |trabalho )/i.test(summary)
	) {
		return '';
	}
	if (lang === 'en' && /^(i |i'm |i’ve |i've )/i.test(summary)) return asSentence(summary);
	if (lang === 'pt' && /^(eu |sou |trabalho |atuo )/i.test(summary)) return asSentence(summary);
	// Neutral short pitch OK if already sentence-like and not too CV-ish
	if (summary.length <= 140 && /[.!?]$/.test(summary)) return summary;
	return '';
}

function educationProse(profile: Profile, lang: LetterLang): string {
	const edu = profile.education[0];
	if (!edu) return '';
	const degree = clean(edu.degree);
	const school = clean(edu.school);
	if (!degree && !school) return '';
	if (lang === 'en') {
		if (degree && school) return `I studied ${degree} at ${school}.`;
		return school ? `I studied at ${school}.` : `I studied ${degree}.`;
	}
	if (degree && school) return `Minha formação inclui ${degree} em ${school}.`;
	return school ? `Minha formação inclui ${school}.` : `Minha formação inclui ${degree}.`;
}

const MONTHS_EN = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
const MONTHS_PT = [
	'janeiro',
	'fevereiro',
	'março',
	'abril',
	'maio',
	'junho',
	'julho',
	'agosto',
	'setembro',
	'outubro',
	'novembro',
	'dezembro'
];

function letterDate(lang: LetterLang, now = new Date()): string {
	const day = now.getUTCDate();
	const month = now.getUTCMonth();
	const year = now.getUTCFullYear();
	if (lang === 'pt') return `${day} de ${MONTHS_PT[month]} de ${year}`;
	return `${MONTHS_EN[month]} ${day}, ${year}`;
}

function openingLine(
	company: string,
	role: string,
	lang: LetterLang,
	template: LetterTemplate
): string {
	const oxford = template.id === 'oxford-traditional';
	if (lang === 'en') {
		if (oxford) {
			return company
				? `I wish to apply for the ${role} position at ${company}.`
				: `I wish to apply for ${role}.`;
		}
		return company
			? `I am writing to apply for the ${role} role at ${company}.`
			: `I am writing to apply for ${role}.`;
	}
	return company ? `Candidato-me à vaga de ${role} em ${company}.` : `Candidato-me a ${role}.`;
}

function closeOffer(company: string, lang: LetterLang): string {
	if (lang === 'en') {
		return company
			? `I would welcome the opportunity to discuss how I can contribute at ${company}.`
			: 'I would welcome the opportunity to discuss how I can contribute.';
	}
	return company
		? `Fico à disposição para conversar sobre como posso contribuir em ${company}.`
		: 'Fico à disposição para conversar sobre como posso contribuir.';
}

function headerLines(profile: Profile, lang: LetterLang): string[] {
	const id = profile.identity;
	const lines = [
		clean(id.fullName) || candidateFallback(lang),
		clean(id.headline),
		[clean(id.phone), clean(id.email)].filter(Boolean).join(' · '),
		[clean(id.location), ...profile.links.slice(0, 2)].filter(Boolean).join(' · ')
	].filter(Boolean);
	return lines;
}

function resolveTemplate(input: LetterBuildInput): LetterTemplate {
	if (input.template) return input.template;
	return getLetterTemplate(input.templateId);
}

function joinParts(...parts: string[]): string {
	return parts
		.map((p) => p.trim())
		.filter(Boolean)
		.join(' ');
}

/**
 * Paragraph jobs for each model — prose, not one leftover field per slot.
 * Skills inventories and third-person bullet walls stay out.
 */
function paragraphsForModel(ctx: {
	profile: Profile;
	approvedFacts: CompanyFact[];
	lang: LetterLang;
	template: LetterTemplate;
	company: string;
	role: string;
	brProof?: string;
}): string[] {
	const { profile, lang, template, company, role, approvedFacts } = ctx;
	const bulletLimit = template.length === 'brief' ? 0 : template.length === 'concise' ? 1 : 2;
	const opening = openingLine(company, role, lang, template);
	const why = whyCompany(approvedFacts, company, lang);
	const proof = proofParagraph(profile, lang, bulletLimit);
	const edu = educationProse(profile, lang);
	const close = closeOffer(company, lang);
	const match = matchSentence(profile, role, lang);
	const pitch = summaryForLetter(profile, lang);

	switch (template.id) {
		case 'harvard-mcs':
			return [opening, proof, joinParts(why, close)];
		case 'stanford-career':
			return [joinParts(opening, pitch), proof, joinParts(why, close)];
		case 'oxford-traditional':
			return [opening, why, joinParts(proof, edu), close];
		case 'br-formal':
			return [
				joinParts(opening, experienceLine(profile, lang)),
				ctx.brProof || match || proof,
				why,
				close
			];
		case 'stanford-email':
			return [opening, proofSentences(profile, lang, 1)[0] ?? proof, why];
		case 'europass-motivation':
			return [opening, proof, joinParts(why, close)];
		default:
			return [opening, proof, joinParts(why, close)];
	}
}

export function letterNamesJobTitle(paragraphs: string[], jobTitle: string): boolean {
	const title = jobTitle.trim().toLowerCase();
	if (!title) return false;
	const first = paragraphs[0] ?? '';
	const sentence = first.split(/(?<=[.!?])\s/)[0] ?? first;
	return sentence.toLowerCase().includes(title);
}

export function isSkillsInventoryParagraph(paragraph: string): boolean {
	return /skills i can put to work|compet[eê]ncias que posso trazer|i can bring to this role include/i.test(
		paragraph
	);
}

export function isBulletWallParagraph(paragraph: string): boolean {
	const hits = paragraph.match(/\b(Desenvolveu|Criou|Ministrou|Implementou|Arquitetou)\b/g);
	return (hits?.length ?? 0) >= 2;
}

/**
 * Shared paper letter: sender, date, inside address when the company is known,
 * salutation, paragraphs, close, typed name.
 */
export function renderLetterDocument(input: {
	template: LetterTemplate;
	lang: LetterLang;
	profile: Profile;
	company: string;
	paragraphs: string[];
}): { html: string; plainText: string } {
	const name = clean(input.profile.identity.fullName) || candidateFallback(input.lang);
	const hello = letterSalutation(input.template, input.lang);
	const signoff = letterClose(input.template, input.lang);
	const header = headerLines(input.profile, input.lang);
	const date = letterDate(input.lang);
	const inside = input.company ? [input.company] : [];
	const plainText = [
		...header,
		'',
		date,
		...(inside.length ? ['', ...inside] : []),
		'',
		hello,
		'',
		...input.paragraphs.flatMap((p) => [p, '']),
		signoff,
		name
	].join('\n');
	const html = assembleLetterHtml({
		length: input.template.length,
		templateId: input.template.id,
		headerLines: header,
		date,
		insideAddress: inside,
		salutation: hello,
		paragraphs: input.paragraphs,
		close: signoff,
		signName: name
	});
	return { html, plainText };
}

/**
 * Deterministic cover letter from Profile + Job + approved facts + letter model.
 * Does not invent employers, dates, or metrics.
 * Refuses a letter whose first sentence has no job title.
 */
export function buildLetterDeterministic(input: LetterBuildInput): BuiltLetter {
	const template = resolveTemplate(input);
	const profile = sanitizeProfileForGenerate(input.profile);
	const job = jobWithUrlHints(input.job);
	const approvedFacts = input.approvedFacts;
	const lang = input.lang ?? template.defaultLang ?? 'en';
	const company = clean(job.companyName);
	const role = clean(job.jobTitle);

	if (!role) {
		return {
			html: '',
			plainText: '',
			paragraphs: [],
			templateId: template.id,
			blockedReason: 'missing_job_title'
		};
	}

	const paragraphs = paragraphsForModel({
		profile,
		approvedFacts,
		lang,
		template,
		company,
		role,
		brProof:
			template.id === 'br-formal' && lang === 'pt'
				? brazilianProof(input.profile, resolvePromptJobSpec(job, input.jobSpec))
				: undefined
	}).filter(Boolean);

	if (!letterNamesJobTitle(paragraphs, role)) {
		return {
			html: '',
			plainText: '',
			paragraphs: [],
			templateId: template.id,
			blockedReason: 'missing_job_title'
		};
	}

	const rendered = renderLetterDocument({ template, lang, profile, company, paragraphs });
	return { ...rendered, paragraphs, templateId: template.id };
}

export function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** Prefer allowlistFromProfileJobFacts for new call sites. */
export function allowlistFromContext(input: LetterBuildInput): string[] {
	return allowlistFromProfileJobFacts({
		profile: input.profile,
		job: input.job,
		approvedFacts: input.approvedFacts
	});
}
