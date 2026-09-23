import type { CompanyFact, JobTarget } from '$lib/domain/application';
import type { LetterSlot, LetterTemplate } from '$lib/domain/letter-template';
import { getLetterTemplate, letterClose, letterSalutation } from '$lib/domain/letter-template';
import type { Profile } from '$lib/domain/profile';
import { allowlistFromProfileJobFacts } from '$lib/ai/allowlist';
import { narrativeClaims } from '$lib/text/claims';

export type LetterLang = 'en' | 'pt';

export type LetterBuildInput = {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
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
};

function clean(s: string | undefined): string {
	return (s ?? '').trim().replace(/\s+/g, ' ');
}

function asSentence(value: string): string {
	const t = clean(value);
	if (!t) return '';
	return /[.!?…]$/.test(t) ? t : `${t}.`;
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

function skillsLine(profile: Profile, job: JobTarget, lang: LetterLang): string {
	const skills = profile.skills.slice(0, 8);
	const overlap = skills.filter((s) =>
		job.keywords.some((k) => s.toLowerCase().includes(k) || k.includes(s.toLowerCase()))
	);
	const list = (overlap.length ? overlap : skills).slice(0, 6);
	if (!list.length) {
		return lang === 'en'
			? 'I am glad to walk through the skills and projects on my CV.'
			: 'Fico à disposição para detalhar as competências e projetos do CV.';
	}
	if (lang === 'en') {
		return `Skills I can put to work on this role include ${list.join(', ')}.`;
	}
	return `Competências que posso trazer para esta vaga incluem ${list.join(', ')}.`;
}

function whyCompany(facts: CompanyFact[], company: string, lang: LetterLang): string {
	// Skip labeled metadata (`Company: X`) — those leak into openers as "What draws me to Skeelo: Company: Skeelo."
	const claim = narrativeClaims(facts.map((f) => f.claim))[0];
	if (claim) {
		const short = claim.length > 180 ? `${claim.slice(0, 177)}…` : claim;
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

function proofParagraph(profile: Profile, lang: LetterLang, bulletLimit: number): string {
	const bullets = pickBullets(profile, bulletLimit);
	if (!bullets.length) return experienceLine(profile, lang);
	const joined = bullets.map((b) => asSentence(b)).join(' ');
	const lead = experienceLine(profile, lang);
	return `${lead} ${joined}`;
}

function educationLine(profile: Profile, lang: LetterLang): string {
	const edu = profile.education[0];
	if (!edu) return '';
	const bits = [clean(edu.degree), clean(edu.school)].filter(Boolean);
	if (!bits.length) return '';
	if (lang === 'en') return `Education: ${bits.join(', ')}.`;
	return `Formação: ${bits.join(', ')}.`;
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

function headerLines(profile: Profile): string[] {
	const id = profile.identity;
	const lines = [
		clean(id.fullName) || 'Candidate',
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

function slotText(
	slot: LetterSlot,
	ctx: {
		profile: Profile;
		job: JobTarget;
		approvedFacts: CompanyFact[];
		lang: LetterLang;
		template: LetterTemplate;
		company: string;
		role: string;
	}
): string {
	const bulletLimit =
		ctx.template.length === 'brief' ? 1 : ctx.template.length === 'concise' ? 2 : 3;
	switch (slot) {
		case 'opening':
			return openingLine(ctx.company, ctx.role, ctx.lang, ctx.template);
		case 'summary': {
			const summary = clean(ctx.profile.summary);
			return summary ? asSentence(summary) : '';
		}
		case 'proof':
			return proofParagraph(ctx.profile, ctx.lang, bulletLimit);
		case 'skills':
			return skillsLine(ctx.profile, ctx.job, ctx.lang);
		case 'why_company':
			return whyCompany(ctx.approvedFacts, ctx.company, ctx.lang);
		case 'education':
			return educationLine(ctx.profile, ctx.lang);
		case 'close_offer':
			return closeOffer(ctx.company, ctx.lang);
	}
}

/**
 * Deterministic cover letter from Profile + Job + approved facts + letter model.
 * Does not invent employers, dates, or metrics.
 */
export function buildLetterDeterministic(input: LetterBuildInput): BuiltLetter {
	const template = resolveTemplate(input);
	const { profile, job, approvedFacts } = input;
	const lang = input.lang ?? template.defaultLang ?? 'en';
	const company = clean(job.companyName);
	const role = clean(job.jobTitle) || (lang === 'en' ? 'the open role' : 'a vaga em aberto');

	const ctx = { profile, job, approvedFacts, lang, template, company, role };
	const paragraphs = template.slots.map((slot) => slotText(slot, ctx)).filter(Boolean);

	const name = clean(profile.identity.fullName) || 'Candidate';
	const hello = letterSalutation(template, lang);
	const signoff = letterClose(template, lang);
	const header = headerLines(profile);

	const plainText = [
		...header,
		'',
		hello,
		'',
		...paragraphs.flatMap((p) => [p, '']),
		signoff,
		name
	].join('\n');

	const html = [
		`<p>${header.map(escapeHtml).join('<br>')}</p>`,
		`<p>${escapeHtml(hello)}</p>`,
		...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
		`<p>${escapeHtml(signoff)}<br>${escapeHtml(name)}</p>`
	].join('');

	return { html, plainText, paragraphs, templateId: template.id };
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
