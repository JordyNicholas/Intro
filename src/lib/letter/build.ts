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
import type { DraftApprovalSnapshot } from '$lib/fit/draft-approval';
import { cvExperienceOptions } from '$lib/cv/experience-plan';

export type LetterLang = 'en' | 'pt';

export type LetterBuildInput = {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
	jobSpec?: ApplicationJobSpec | JobSpec | null;
	/** The server's fresh Fit approval, never a client-supplied list of claims. */
	reviewedProof?: DraftApprovalSnapshot;
	/** Server-selected evidence IDs from this request's reviewed proof menu. */
	reviewedProofSelection?: readonly string[];
	/** Server-rendered literal proof from an explicit, revalidated letter-only choice. */
	explicitLetterProof?: string;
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

function experienceLine(top: Profile['experience'][number] | undefined, lang: LetterLang): string {
	if (!top) return '';
	const title = clean(top.title);
	const company = clean(top.company);
	if (!title && !company) return '';
	const when = [clean(top.start), clean(top.end)].filter(Boolean).join(' – ');
	const place = company ? `${lang === 'en' ? 'at' : 'em'} ${company}` : '';
	const role = title ? `${lang === 'en' ? 'as' : 'como'} ${title}` : '';
	const lead = lang === 'en' ? 'I have worked' : 'Trabalhei';
	return `${joinParts(lead, role, place)}${when ? ` (${when})` : ''}.`;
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
	return '';
}

/** Third-person CV verbs pasted into a letter read as a bullet wall. */
function isThirdPersonBullet(bullet: string): boolean {
	return /^(desenvolveu|criou|ministrou|implementou|arquitetou|gerenciou|realizou|participou|coordenou|liderou|foi responsável|she |he )\b/i.test(
		bullet.trim()
	);
}

function proofParagraph(profile: Profile, lang: LetterLang, bulletLimit: number): string {
	const attributed: string[] = [];
	let remaining = Math.min(bulletLimit, 2);
	for (const experience of profile.experience) {
		if (remaining <= 0) break;
		const lead = experienceLine(experience, lang);
		// A role with no title or employer cannot be safely distinguished in a multi-role letter.
		if (!lead && profile.experience.length > 1) continue;
		const bullets = experience.bullets
			.map(clean)
			.filter((bullet) => bullet && !isThirdPersonBullet(bullet))
			.slice(0, remaining)
			.map(asSentence);
		if (!bullets.length) continue;
		attributed.push(joinParts(lead, ...bullets));
		remaining -= bullets.length;
	}
	return attributed.length ? attributed.join(' ') : experienceLine(profile.experience[0], lang);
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

const EN_PROOF_VERBS =
	/^(?:I\s+)?(built|created|designed|developed|implemented|improved|increased|led|managed|organized|reduced|wrote)\s+(?!by\b)(.+)$/iu;

function conciseProof(profile: Profile, jobSpec: JobSpec, lang: LetterLang): string {
	const matches = profile.experience.flatMap((experience) => {
		const company = clean(experience.company);
		if (!company) return [];
		// Keep stored bullets separate so a wrapped fragment cannot join a second claim.
		return experience.bullets.flatMap((raw) => {
			const bullet = clean(raw).replace(/^[-•*·–—]\s+/u, '');
			const required = jobSpec.mustHave.filter((term) => contentHasTerm(bullet, term)).length;
			const keywords = jobSpec.keywords.filter((term) => contentHasTerm(bullet, term)).length;
			if (!required && !keywords) return [];
			const verb = lang === 'en' ? EN_PROOF_VERBS.exec(bullet) : null;
			const text =
				lang === 'pt'
					? ptAccomplishment(bullet, company)
					: verb
						? asSentence(`At ${company}, I ${verb[1]!.toLowerCase()} ${verb[2]}`)
						: '';
			return text && text.length <= 210 ? [{ text, required, keywords }] : [];
		});
	});
	matches.sort((a, b) => b.required - a.required || b.keywords - a.keywords);
	return matches[0]?.text ?? '';
}

/** Render an exact passage without interpreting the requirement or review note.
 * A single quoted accomplishment under its original role is the conservative
 * interim rendering; no third-person conversion, truncation or model rewrite. */
export function renderExplicitLetterProof(
	profile: Profile,
	reference: DraftApprovalSnapshot['candidate'][number],
	template: LetterTemplate,
	lang: LetterLang
): string | null {
	const roles = profile.experience.filter(({ id }) => id === reference.owner?.id);
	const role = roles[0];
	const text = clean(reference.text);
	if (
		reference.section !== 'experience' ||
		reference.field !== 'bullets' ||
		roles.length !== 1 ||
		!role?.company?.trim() ||
		!role.bullets.some((bullet) => clean(bullet) === text)
	)
		return null;
	const lead = experienceLine(role, lang);
	const proof = `${lead} ${lang === 'pt' ? 'Um resultado desse trabalho:' : 'One result of that work:'} “${text}”`;
	// A brief email must not silently accept a full-length résumé paragraph.
	if (!text || proof.length > (template.length === 'brief' ? 300 : 650)) return null;
	return proof;
}

/** Scope the proof paragraph, not the underlying profile or its exported identity. */
function reviewedLetterCandidates(profile: Profile, approval: DraftApprovalSnapshot) {
	const required = new Set(
		approval.decisions
			.filter((decision) => decision.origin === 'mustHave')
			.map((d) => d.fingerprint)
	);
	const roles = new Map(profile.experience.map((role) => [role.id, role]));
	const choices = cvExperienceOptions(approval).sort(
		(a, b) =>
			Number(required.has(b.pick.decisionFingerprint)) -
			Number(required.has(a.pick.decisionFingerprint))
	);
	const seen = new Map<string, Set<string>>();
	return choices.flatMap(({ pick, text }) => {
		const role = roles.get(pick.roleId);
		if (
			!role ||
			!role.company?.trim() ||
			!role.bullets.some((value) => clean(value) === clean(text))
		) {
			return [];
		}
		const bullets = seen.get(role.id) ?? new Set<string>();
		if (bullets.has(text)) return [];
		bullets.add(text);
		seen.set(role.id, bullets);
		return [{ role, text: clean(text), id: pick.evidenceId }];
	});
}

function renderReviewedProof(
	profile: Profile,
	ranked: ReturnType<typeof reviewedLetterCandidates>,
	template: LetterTemplate,
	lang: LetterLang
): string {
	if (template.id === 'br-formal' && lang === 'pt') {
		return ranked
			.flatMap(({ role, text }) => {
				const sentence = ptAccomplishment(text, clean(role.company));
				return sentence ? [sentence] : [];
			})
			.slice(0, 2)
			.join(' ');
	}
	if (template.id === 'stanford-email') {
		for (const { role, text } of ranked) {
			const verb = lang === 'en' ? EN_PROOF_VERBS.exec(text) : null;
			const sentence =
				lang === 'pt'
					? ptAccomplishment(text, clean(role.company))
					: verb
						? asSentence(
								'At ' + clean(role.company) + ', I ' + verb[1]!.toLowerCase() + ' ' + verb[2]
							)
						: '';
			if (sentence && sentence.length <= 210) return sentence;
		}
		return '';
	}
	const limit = template.length === 'brief' ? 0 : template.length === 'concise' ? 1 : 2;
	const selected = ranked.filter(({ text }) => !isThirdPersonBullet(text)).slice(0, limit);
	const grouped = new Map<string, Profile['experience'][number]>();
	for (const { role, text } of selected) {
		const existing = grouped.get(role.id);
		if (existing) existing.bullets.push(text);
		else grouped.set(role.id, { ...role, bullets: [text] });
	}
	return grouped.size
		? proofParagraph({ ...profile, experience: [...grouped.values()] }, lang, limit)
		: '';
}

/** Offer only passages this exact template knows how to render under the owning role. */
export function letterProofMenu(input: LetterBuildInput, template: LetterTemplate) {
	const limit =
		template.id === 'stanford-email'
			? 1
			: template.id === 'br-formal' && input.lang === 'pt'
				? 2
				: template.length === 'brief'
					? 0
					: template.length === 'concise'
						? 1
						: 2;
	if (!input.reviewedProof || !limit) return { limit: 0, options: [] };
	const profile = sanitizeProfileForGenerate(input.profile);
	const options = reviewedLetterCandidates(profile, input.reviewedProof)
		.filter((row) => renderReviewedProof(profile, [row], template, input.lang))
		.map(({ id, text, role }) => ({ id, text, title: role.title, company: role.company }));
	return { limit, options };
}

function selectReviewedProof(
	profile: Profile,
	approval: DraftApprovalSnapshot,
	template: LetterTemplate,
	lang: LetterLang,
	selectedIds?: readonly string[]
): string {
	const choices = reviewedLetterCandidates(profile, approval);
	const ranked = selectedIds
		? selectedIds.flatMap((id) => choices.filter((choice) => choice.id === id).slice(0, 1))
		: choices;
	return renderReviewedProof(profile, ranked, template, lang);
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

export function openingLine(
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

export function closeOffer(company: string, lang: LetterLang): string {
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
	emailProof?: string;
	reviewedProof?: string;
}): string[] {
	const { profile, lang, template, company, role, approvedFacts } = ctx;
	const bulletLimit = template.length === 'brief' ? 0 : template.length === 'concise' ? 1 : 2;
	const opening = openingLine(company, role, lang, template);
	const why = whyCompany(approvedFacts, company, lang);
	const lead = experienceLine(profile.experience[0], lang);
	const proof = ctx.reviewedProof ?? proofParagraph(profile, lang, bulletLimit);
	const edu = educationProse(profile, lang);
	const evidence = proof || edu;
	const close = closeOffer(company, lang);
	const pitch = summaryForLetter(profile, lang);

	switch (template.id) {
		case 'harvard-mcs':
			return [opening, evidence, joinParts(why, close)];
		case 'stanford-career':
			return [joinParts(opening, pitch), evidence, joinParts(why, close)];
		case 'oxford-traditional':
			return [opening, why, joinParts(proof, edu), close];
		case 'br-formal':
			return ctx.brProof
				? [joinParts(opening, lead), ctx.brProof, why, close]
				: [opening, evidence, why, close];
		case 'stanford-email':
			return [
				opening,
				ctx.reviewedProof !== undefined ? evidence : ctx.emailProof || lead || edu,
				joinParts(why, close)
			];
		case 'europass-motivation':
			return [opening, evidence, joinParts(why, close)];
		default:
			return [opening, evidence, joinParts(why, close)];
	}
}

function firstLetterSentence(paragraphs: string[]): string {
	const first = paragraphs[0] ?? '';
	return (first.split(/(?<=[.!?])\s/)[0] ?? first).trim().toLowerCase();
}

/** Return the shorter spelling only for a verified opening of the same vacancy. */
export function openingRoleWithoutBadge(paragraphs: string[], jobTitle: string): string | null {
	const title = jobTitle.trim().toLowerCase();
	// Validation only: preserve every qualifier other than an isolated work-arrangement badge.
	const role = title
		.replace(
			/\s+(?:[-–—|·]\s*(?:remote|hybrid|remoto|híbrido)|\((?:remote|hybrid|remoto|híbrido)\))$/u,
			''
		)
		.trim();
	if (!role || role === title) return null;

	// Require an application phrase, not a substring of another level/role or a stray mention.
	const opening = firstLetterSentence(paragraphs).match(
		/(?:^|\s)(?:for\s+(?:the\s+)?|(?:vaga de|cargo de|posição de|candidato-me a)\s+)(.+)$/u
	)?.[1];
	if (!opening?.startsWith(role)) return null;
	const afterRole = opening.slice(role.length);
	return /^(?:[.!?]?$|\s+(?:(?:role|position)(?:[.!?]?$|\s+(?:at|with)\s+)|(?:at|with|em|na|no|da|do)\s+))/u.test(
		afterRole
	)
		? role
		: null;
}

export function letterNamesJobTitle(paragraphs: string[], jobTitle: string): boolean {
	const title = jobTitle.trim().toLowerCase();
	return Boolean(
		title &&
		(firstLetterSentence(paragraphs).includes(title) || openingRoleWithoutBadge(paragraphs, title))
	);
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
		reviewedProof:
			input.explicitLetterProof ??
			(input.reviewedProof
				? selectReviewedProof(
						profile,
						input.reviewedProof,
						template,
						lang,
						input.reviewedProofSelection
					)
				: undefined),
		emailProof:
			!input.reviewedProof && template.id === 'stanford-email'
				? conciseProof(input.profile, resolvePromptJobSpec(job, input.jobSpec), lang)
				: undefined,
		brProof:
			!input.reviewedProof && template.id === 'br-formal' && lang === 'pt'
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
