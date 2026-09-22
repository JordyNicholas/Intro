import type { CompanyFact, JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';

export type LetterLang = 'en' | 'pt';

export type LetterBuildInput = {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
	lang: LetterLang;
};

export type BuiltLetter = {
	html: string;
	plainText: string;
	paragraphs: string[];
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
	const fromJobs = profile.experience.flatMap((e) => e.bullets.map((b) => clean(b))).filter(Boolean);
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
	const claim = facts[0]?.claim;
	if (claim) {
		const short = claim.length > 180 ? `${claim.slice(0, 177)}…` : claim;
		if (lang === 'en') {
			return company
				? `What draws me to ${company}: ${asSentence(short)}`
				: asSentence(short);
		}
		return company
			? `O que me atrai em ${company}: ${asSentence(short)}`
			: asSentence(short);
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

function proofParagraph(profile: Profile, lang: LetterLang): string {
	const bullets = pickBullets(profile, 3);
	if (!bullets.length) return experienceLine(profile, lang);
	const joined =
		lang === 'en'
			? bullets.map((b) => asSentence(b)).join(' ')
			: bullets.map((b) => asSentence(b)).join(' ');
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

function salutation(lang: LetterLang): string {
	return lang === 'en' ? 'Dear Hiring Team,' : 'Prezada equipe de seleção,';
}

function close(lang: LetterLang): string {
	return lang === 'en' ? 'Sincerely,' : 'Atenciosamente,';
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

/**
 * Deterministic cover letter from Profile + Job + approved facts only.
 * Does not invent employers, dates, or metrics.
 */
export function buildLetterDeterministic(input: LetterBuildInput): BuiltLetter {
	const { profile, job, approvedFacts, lang } = input;
	const company = clean(job.companyName);
	const role =
		clean(job.jobTitle) || (lang === 'en' ? 'the open role' : 'a vaga em aberto');

	const opening =
		lang === 'en'
			? company
				? `I am applying for the ${role} role at ${company}.`
				: `I am applying for ${role}.`
			: company
				? `Candidato-me à vaga de ${role} em ${company}.`
				: `Candidato-me a ${role}.`;

	const summary = clean(profile.summary);
	const paragraphs = [
		opening,
		summary ? asSentence(summary) : '',
		proofParagraph(profile, lang),
		skillsLine(profile, job, lang),
		whyCompany(approvedFacts, company, lang),
		educationLine(profile, lang)
	].filter(Boolean);

	const name = clean(profile.identity.fullName) || 'Candidate';
	const hello = salutation(lang);
	const signoff = close(lang);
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

	return { html, plainText, paragraphs };
}

export function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** Allowlist strings the LLM may reuse (no new claims). */
export function allowlistFromContext(input: LetterBuildInput): string[] {
	const { profile, job, approvedFacts } = input;
	const items: string[] = [];
	const id = profile.identity;
	for (const v of [id.fullName, id.headline, id.location, id.email, profile.summary]) {
		if (v) items.push(v);
	}
	for (const e of profile.experience) {
		for (const v of [e.title, e.company, e.start, e.end, ...e.bullets]) {
			if (v) items.push(v);
		}
	}
	for (const e of profile.education) {
		for (const v of [e.school, e.degree, ...e.details]) {
			if (v) items.push(v);
		}
	}
	items.push(...profile.skills, ...profile.languages);
	if (job.companyName) items.push(job.companyName);
	if (job.jobTitle) items.push(job.jobTitle);
	for (const f of approvedFacts) items.push(f.claim);
	return items.map(clean).filter(Boolean);
}
