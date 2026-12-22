import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
import { certificationName, type Profile } from '$lib/domain/profile';
import type { CvSectionId, CvTemplate } from '$lib/domain/template';
import { ALL_SECTIONS } from '$lib/domain/template';
import { cvDensityStyle, cvHeadingHtml } from '$lib/export/doc-chrome';
import { jobWithUrlHints } from '$lib/job/job-url';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import type { JobSpec } from '$lib/job/job-spec';
import { profileEntryLines } from '$lib/profile/entry-details';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { rejoinSoftWrappedLines } from '$lib/text/bullets';
import { clipAtWord } from '$lib/text/clip';
import { foldToken } from '$lib/text/fold';
import { unglueSkillCategories } from '$lib/text/skills';
import { repairSplitSummary } from '$lib/text/summary';

function clean(s: string | undefined): string {
	return (s ?? '').trim();
}

function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function heading(label: string, style: CvTemplate['headingStyle']): string {
	return cvHeadingHtml(label, style, escapeHtml);
}

function densityStyle(density: CvTemplate['density']): string {
	return cvDensityStyle(density).wrapper;
}

function wrapCvSheet(template: CvTemplate, inner: string): string {
	const density = template.density ?? 'balanced';
	const headingStyle = template.headingStyle ?? 'plain';
	const layout = template.layout ?? 'us-classic';
	const classes = [
		'doc-sheet',
		'doc-cv',
		`doc-cv--${density}`,
		`doc-cv--heading-${headingStyle}`,
		`doc-cv--layout-${layout}`
	].join(' ');
	return `<div class="${classes}" data-template-id="${escapeHtml(template.id)}" data-cv-density="${density}" data-cv-heading="${headingStyle}" data-cv-layout="${layout}" style="${densityStyle(density)}">${inner}</div>`;
}

function scoreBullet(bullet: string, terms: string[]): number {
	if (!terms.length) return 0;
	const hay = foldToken(bullet.toLowerCase());
	return terms.reduce((n, k) => (hay.includes(foldToken(k.toLowerCase())) ? n + 1 : n), 0);
}

/** Reorder experience bullets / skills by job keyword + mustHave overlap — never invents text. */
export function emphasizeProfileForJob(
	profile: Profile,
	job: JobTarget | null,
	jobSpec?: ApplicationJobSpec | JobSpec | null
): Profile {
	if (!job) return profile;
	const spec = resolvePromptJobSpec(job, jobSpec);
	const terms = [...spec.keywords, ...spec.mustHave];
	if (!terms.length) return profile;
	return {
		...profile,
		experience: profile.experience.map((exp) => ({
			...exp,
			bullets: [...exp.bullets].sort((a, b) => scoreBullet(b, terms) - scoreBullet(a, terms))
		})),
		leadership: (profile.leadership ?? []).map((exp) => ({
			...exp,
			bullets: [...exp.bullets].sort((a, b) => scoreBullet(b, terms) - scoreBullet(a, terms))
		})),
		skills: [...profile.skills].sort((a, b) => scoreBullet(b, terms) - scoreBullet(a, terms))
	};
}

/**
 * Skills may be flat ("TypeScript") or categorized ("Linguagens: PHP, JS").
 * BR estratégico / Europass prefer category lines when present.
 */
function isCategorySkill(skill: string): boolean {
	return /^[^:]{2,40}:\s*.+/.test(skill);
}

function wrapFlatSkills(skills: string[]): string {
	const chunks: string[] = [];
	let row: string[] = [];
	for (const s of skills) {
		row.push(s);
		if (row.join(' · ').length > 72) {
			chunks.push(row.join(' · '));
			row = [];
		}
	}
	if (row.length) chunks.push(row.join(' · '));
	return chunks
		.map((c) => `<p style="margin:0.15em 0;line-height:1.4">${escapeHtml(c)}</p>`)
		.join('');
}

export function renderSkillsHtml(skills: string[], categorized: boolean): string {
	skills = unglueSkillCategories(skills);
	if (!skills.length) return '';
	const cats = skills.filter(isCategorySkill);
	const flat = skills.filter((s) => !isCategorySkill(s));
	if (categorized && cats.length) {
		const catHtml = cats
			.map((s) => {
				const m = s.match(/^([^:]{2,40}):\s*(.+)$/);
				if (!m) return '';
				return `<p style="margin:0.2em 0;line-height:1.4"><strong>${escapeHtml(m[1]!)}:</strong> ${escapeHtml(m[2]!)}</p>`;
			})
			.join('');
		return catHtml + (flat.length ? wrapFlatSkills(flat) : '');
	}
	return wrapFlatSkills(skills);
}

function roleBullets(exp: Profile['experience'][number], layout: CvTemplate['layout']): string[] {
	let bullets = exp.bullets.map((b) => b.trim()).filter(Boolean);
	if (layout === 'br-strategic') {
		bullets = bullets.filter((b) => !/^tecnologias\s*:/i.test(b));
		bullets = bullets.slice(0, 5);
	}
	return bullets;
}

function experienceBlock(exp: Profile['experience'][number], layout: CvTemplate['layout']): string {
	const company = clean(exp.company);
	const title = clean(exp.title);
	const when = [clean(exp.start), clean(exp.end)].filter(Boolean).join(' – ');
	const loc = clean(exp.location);
	const bullets = roleBullets(exp, layout)
		.map((b) => `<li>${escapeHtml(b)}</li>`)
		.join('');
	const list = bullets
		? `<ul style="margin:0.25em 0 0.7em;padding-left:1.25em;list-style:disc">${bullets}</ul>`
		: '';

	if (layout === 'br-strategic') {
		const parts = [
			company ? `<strong>${escapeHtml(company)}</strong>` : '',
			loc ? escapeHtml(loc) : '',
			title ? escapeHtml(title) : '',
			when ? escapeHtml(when) : ''
		].filter(Boolean);
		return `<div class="doc-role"><p style="margin:0.7em 0 0.15em">${parts.join('<br>')}</p>${list}</div>`;
	}

	const primary = company || title;
	const left = [primary, loc].filter(Boolean).join(' · ');
	const dates = when ? `<span class="doc-dates">${escapeHtml(when)}</span>` : '';
	const showTitle = title && title !== primary;
	return `<div class="doc-role"><p style="margin:0.6em 0 0.15em"><strong>${escapeHtml(left || 'Role')}</strong>${dates}${
		showTitle ? `<br>${escapeHtml(title)}` : ''
	}</p>${list}</div>`;
}

function defaultLabels(lang: 'en' | 'pt'): Record<CvSectionId, string> {
	if (lang === 'pt') {
		return {
			summary: 'Resumo',
			experience: 'Experiência',
			education: 'Formação',
			skills: 'Competências',
			languages: 'Idiomas',
			links: 'Links',
			leadership: 'Liderança'
		};
	}
	return {
		summary: 'Summary',
		experience: 'Experience',
		education: 'Education',
		skills: 'Skills',
		languages: 'Languages',
		links: 'Links',
		leadership: 'Leadership'
	};
}

function resolveLabels(template: CvTemplate, lang: 'en' | 'pt'): Record<CvSectionId, string> {
	const base = defaultLabels(lang);
	if (lang === 'pt' && template.sectionLabelsPt) {
		return { ...base, ...template.sectionLabelsPt };
	}
	if (lang === 'en' && template.sectionLabelsEn) {
		return { ...base, ...template.sectionLabelsEn };
	}
	return base;
}

function summaryForModel(summary: string | undefined, template: CvTemplate, lang: 'en' | 'pt') {
	const text = repairSplitSummary(clean(summary));
	if (!text) return '';
	// Never label a biography as a Stanford objective.
	if (template.id === 'stanford-career') return text.length <= 115 ? text : '';
	if (template.layout !== 'br-strategic') return text;
	const sentences = Array.from(
		new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(text),
		({ segment }) => segment.trim()
	).filter(Boolean);
	const lead = sentences[0] ?? text;
	const outcome = sentences.slice(1).find((line) => /[0-9]/.test(line) && line.length <= 230);
	return outcome && lead.length + outcome.length <= 475
		? `${lead} ${outcome}`
		: clipAtWord(sentences.slice(0, 2).join(' ') || text, 320);
}

function headerLink(profile: Profile, template: CvTemplate): string {
	return template.id === 'harvard-college' || template.id === 'stanford-career'
		? clean(profile.links.find((link) => /^https?:\/\//i.test(link)))
		: '';
}

function linkAndCredentialLines(profile: Profile, template: CvTemplate, lang: 'en' | 'pt') {
	const links = profileEntryLines(profile, 'links', lang);
	if (template.id !== 'europass') return links;
	const credentials = (profile.certifications ?? [])
		.map((cert) => certificationName(cert).trim())
		.filter(Boolean);
	return [...links, ...credentials];
}

function sectionHtml(
	id: CvSectionId,
	profile: Profile,
	template: CvTemplate,
	labels: Record<CvSectionId, string>,
	lang: 'en' | 'pt'
): string {
	const h = (label: string) => heading(label, template.headingStyle);
	const layout = template.layout ?? 'us-classic';

	switch (id) {
		case 'summary': {
			const summary = summaryForModel(profile.summary, template, lang);
			return summary ? `${h(labels.summary)}<p>${escapeHtml(summary)}</p>` : '';
		}
		case 'experience': {
			if (!profile.experience.length) return '';
			const blocks = profile.experience.map((exp) => experienceBlock(exp, layout)).join('');
			return `${h(labels.experience)}${blocks}`;
		}
		case 'leadership': {
			const items = profile.leadership ?? [];
			if (!items.length) return '';
			const blocks = items.map((exp) => experienceBlock(exp, layout)).join('');
			return `${h(labels.leadership)}${blocks}`;
		}
		case 'education': {
			if (!profile.education.length) return '';
			const blocks = profile.education
				.map((ed) => {
					if (layout === 'br-strategic') {
						// Modelo BR: instituição → curso → período (+ keywords)
						const degree = clean(ed.degree);
						const school = clean(ed.school);
						const when = [clean(ed.start), clean(ed.end)].filter(Boolean).join(' – ');
						const details = ed.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
						const lines = [
							school ? `<strong>${escapeHtml(school)}</strong>` : '',
							degree ? escapeHtml(degree) : '',
							when ? escapeHtml(when) : ''
						].filter(Boolean);
						return `<div class="doc-role"><p style="margin:0.6em 0 0.15em">${lines.join('<br>') || '<strong>Educação</strong>'}</p>${
							details ? `<ul style="margin:0.2em 0 0.6em;padding-left:1.2em">${details}</ul>` : ''
						}</div>`;
					}
					const school = clean(ed.school);
					const degree = clean(ed.degree);
					const when = [clean(ed.start), clean(ed.end)].filter(Boolean).join(' – ');
					const details = ed.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
					const left = [school, degree].filter(Boolean).join(' · ') || 'Education';
					const dates = when ? `<span class="doc-dates">${escapeHtml(when)}</span>` : '';
					return `<div class="doc-role"><p style="margin:0.6em 0 0.15em"><strong>${escapeHtml(left)}</strong>${dates}</p>${
						details ? `<ul style="margin:0.2em 0 0.6em;padding-left:1.2em">${details}</ul>` : ''
					}</div>`;
				})
				.join('');
			return `${h(labels.education)}${blocks}`;
		}
		case 'skills': {
			const languageLines =
				template.id === 'stanford-career' || template.id === 'harvard-college'
					? profileEntryLines(profile, 'languages', lang)
					: [];
			if (!profile.skills.length && !languageLines.length) return '';
			const categorized = layout === 'br-strategic' || layout === 'europass';
			return `${h(labels.skills)}${renderSkillsHtml([...profileEntryLines(profile, 'skills', lang), ...languageLines], categorized)}`;
		}
		case 'languages': {
			if (!profile.languages.length) return '';
			return `${h(labels.languages)}<p>${escapeHtml(profileEntryLines(profile, 'languages', lang).join(' · '))}</p>`;
		}
		case 'links': {
			const lines = linkAndCredentialLines(profile, template, lang);
			if (!lines.length) return '';
			return `${h(labels.links)}<p>${lines.map((l) => escapeHtml(l)).join('<br>')}</p>`;
		}
	}
}

export type BuildCvInput = {
	profile: Profile;
	template: CvTemplate;
	job?: JobTarget | null;
	/** Stored or prompt JobSpec — source of posting vocabulary when present. */
	jobSpec?: ApplicationJobSpec | JobSpec | null;
	lang?: 'en' | 'pt';
	sectionOrder?: CvSectionId[];
};

export type CvDraftSection = {
	id: CvSectionId;
	heading: string;
	body: string;
};

function experiencePlain(exp: Profile['experience'][number], layout: CvTemplate['layout']): string {
	const company = clean(exp.company);
	const title = clean(exp.title);
	const when = [clean(exp.start), clean(exp.end)].filter(Boolean).join(' – ');
	const loc = clean(exp.location);
	const bullets = exp.bullets.map((b) => `- ${b}`).join('\n');
	if (layout === 'br-strategic') {
		return [company, loc, title, when, bullets].filter(Boolean).join('\n');
	}
	return [
		[title, company].filter(Boolean).join(' · '),
		[when, loc].filter(Boolean).join(' · '),
		bullets
	]
		.filter(Boolean)
		.join('\n');
}

function sectionPlain(
	id: CvSectionId,
	profile: Profile,
	template: CvTemplate,
	lang: 'en' | 'pt'
): string {
	const layout = template.layout ?? 'us-classic';
	switch (id) {
		case 'summary':
			return summaryForModel(profile.summary, template, lang);
		case 'experience':
			return profile.experience.map((e) => experiencePlain(e, layout)).join('\n\n');
		case 'leadership':
			return (profile.leadership ?? []).map((e) => experiencePlain(e, layout)).join('\n\n');
		case 'education':
			return profile.education
				.map((ed) => {
					const title = [clean(ed.degree), clean(ed.school)].filter(Boolean).join(' · ');
					const when = [clean(ed.start), clean(ed.end)].filter(Boolean).join(' – ');
					const details = ed.details.map((d) => `- ${d}`).join('\n');
					return [title, when, details].filter(Boolean).join('\n');
				})
				.join('\n\n');
		case 'skills':
			return [
				...profileEntryLines(profile, 'skills', lang),
				...(template.id === 'stanford-career' || template.id === 'harvard-college'
					? profileEntryLines(profile, 'languages', lang)
					: [])
			].join('\n');
		case 'languages':
			return profileEntryLines(profile, 'languages', lang).join(' · ');
		case 'links':
			return linkAndCredentialLines(profile, template, lang).join('\n');
	}
}

export function prepareCvProfile(input: BuildCvInput): Profile {
	const job = input.job ? jobWithUrlHints(input.job) : null;
	return emphasizeProfileForJob(sanitizeProfileForGenerate(input.profile), job, input.jobSpec);
}

/** Represent the same role bullets that the template actually renders. */
export function canonicalCvExperience(
	profile: Profile,
	template: CvTemplate,
	lang: 'en' | 'pt'
): CvDraftSection {
	const layout = template.layout ?? 'us-classic';
	return {
		id: 'experience',
		heading: resolveLabels(template, lang).experience,
		body: profile.experience
			.map((role) => experiencePlain({ ...role, bullets: roleBullets(role, layout) }, layout))
			.join('\n\n')
			.trim()
	};
}

/** Plain-text draft for LLM tailor prompts (facts only, no invented content). */
export function buildCvDraftForPrompt(input: BuildCvInput): {
	headerLines: string[];
	sections: CvDraftSection[];
	sectionOrder: CvSectionId[];
	lang: 'en' | 'pt';
} {
	const { template } = input;
	const lang: 'en' | 'pt' = input.lang ?? template.defaultLang ?? 'en';
	const profile = prepareCvProfile(input);
	const sectionOrder =
		template.kind === 'curated' && template.sections.length
			? template.sections
			: input.sectionOrder?.length
				? input.sectionOrder
				: template.sections.length
					? template.sections
					: ALL_SECTIONS;
	const labels = resolveLabels(template, lang);
	const id = profile.identity;
	const br = (template.layout ?? 'us-classic') === 'br-strategic';
	const contactSep = br ? ' • ' : ' · ';
	const headerLines = [
		clean(id.fullName) || (lang === 'pt' ? 'Candidato' : 'Candidate'),
		clean(id.headline),
		[clean(id.email), clean(id.phone), clean(id.location), headerLink(profile, template)]
			.filter(Boolean)
			.join(contactSep)
	].filter(Boolean);

	const sections: CvDraftSection[] = [];
	for (const sid of sectionOrder) {
		const body = sectionPlain(sid, profile, template, lang).trim();
		if (!body) continue;
		sections.push({ id: sid, heading: labels[sid], body });
	}
	return { headerLines, sections, sectionOrder, lang };
}

function bodyPlainToHtml(body: string): string {
	const blocks = body
		.split(/\n\s*\n/)
		.map((b) => b.trim())
		.filter(Boolean);
	if (!blocks.length) return '';
	return blocks
		.map((block) => {
			const lines = rejoinSoftWrappedLines(
				block
					.split('\n')
					.map((l) => l.trim())
					.filter(Boolean)
			);
			const bulletLines = lines.filter((l) => /^[-•*]\s+/.test(l));
			const nonBullet = lines.filter((l) => !/^[-•*]\s+/.test(l));
			// Mixed: role header lines + bullets
			if (
				bulletLines.length > 0 &&
				nonBullet.length > 0 &&
				bulletLines.length + nonBullet.length === lines.length
			) {
				const header = nonBullet.map(escapeHtml).join('<br>');
				const items = bulletLines
					.map((l) => `<li>${escapeHtml(l.replace(/^[-•*]\s+/, ''))}</li>`)
					.join('');
				return `<div class="doc-role"><p style="margin:0.6em 0 0.15em">${header}</p><ul style="margin:0.2em 0 0.6em;padding-left:1.25em">${items}</ul></div>`;
			}
			if (bulletLines.length === lines.length && lines.length > 0) {
				const items = lines
					.map((l) => `<li>${escapeHtml(l.replace(/^[-•*]\s+/, ''))}</li>`)
					.join('');
				return `<ul style="margin:0.2em 0 0.6em;padding-left:1.25em">${items}</ul>`;
			}
			const withBreaks = lines.map(escapeHtml).join('<br>');
			return `<p style="margin:0.6em 0 0.15em">${withBreaks}</p>`;
		})
		.join('');
}

/** Assemble CV HTML from LLM (or deterministic) tailored sections + template chrome. */
export function assembleCvHtmlFromTailored(input: {
	template: CvTemplate;
	lang: 'en' | 'pt';
	headerLines: string[];
	sections: { id: string; body: string }[];
	labels?: Record<CvSectionId, string>;
	canonicalExperienceProfile?: Profile;
	/** Render approved source-owned structured entries with the original template layout. */
	canonicalSourceProfile?: Profile;
}): string {
	const labels = input.labels ?? resolveLabels(input.template, input.lang);
	const parts: string[] = [];
	parts.push(`<p style="margin:0 0 0.8em">${input.headerLines.map(escapeHtml).join('<br>')}</p>`);
	const modelOrder = input.template.sections;
	const incoming = input.sections.filter((section) => section.body.trim());
	const ordered = modelOrder.length
		? modelOrder
				.map((id) => incoming.find((section) => section.id === id))
				.filter((section): section is (typeof incoming)[number] => Boolean(section))
		: incoming;
	for (const section of ordered) {
		const body = section.body.trim();
		if (!body) continue;
		const id = section.id as CvSectionId;
		if (id === 'experience' && input.canonicalExperienceProfile) {
			parts.push(
				sectionHtml(id, input.canonicalExperienceProfile, input.template, labels, input.lang)
			);
			continue;
		}
		if (
			input.canonicalSourceProfile &&
			['education', 'leadership', 'languages', 'links'].includes(id)
		) {
			parts.push(sectionHtml(id, input.canonicalSourceProfile, input.template, labels, input.lang));
			continue;
		}
		const label = labels[id] ?? section.id;
		const prose = id === 'summary' || id === 'skills' ? repairSplitSummary(body) : body;
		parts.push(heading(label, input.template.headingStyle));
		parts.push(
			id === 'skills'
				? renderSkillsHtml(unglueSkillCategories(prose.split('\n')), true)
				: bodyPlainToHtml(prose)
		);
	}
	return wrapCvSheet(input.template, parts.join(''));
}

/**
 * Deterministic CV HTML from Profile + template section order only.
 * Never invents employers, dates, metrics, or leadership entries.
 */
export function buildCvHtml(input: BuildCvInput): string {
	const { template } = input;
	const lang: 'en' | 'pt' = input.lang ?? template.defaultLang ?? 'en';
	const profile = prepareCvProfile(input);
	const order =
		template.kind === 'curated' && template.sections.length
			? template.sections
			: input.sectionOrder?.length
				? input.sectionOrder
				: template.sections.length
					? template.sections
					: ALL_SECTIONS;

	const labels = resolveLabels(template, lang);

	const id = profile.identity;
	const br = (template.layout ?? 'us-classic') === 'br-strategic';
	const contactSep = br ? ' • ' : ' · ';
	const headerBits = [
		clean(id.fullName) || (lang === 'pt' ? 'Candidato' : 'Candidate'),
		clean(id.headline),
		[clean(id.email), clean(id.phone), clean(id.location), headerLink(profile, template)]
			.filter(Boolean)
			.join(contactSep)
	].filter(Boolean);

	const name = headerBits[0] ?? '';
	const meta = headerBits.slice(1);
	const headerHtml = [
		name
			? `<h1 class="doc-name" style="font-size:15pt;font-weight:600;margin:0 0 0.2em;letter-spacing:0;text-transform:none;border:0">${escapeHtml(name)}</h1>`
			: '',
		meta.length
			? `<p class="doc-meta" style="margin:0 0 0.8em">${meta.map(escapeHtml).join(br ? ' · ' : '<br>')}</p>`
			: ''
	].join('');

	const body = order
		.map((sid) => sectionHtml(sid, profile, template, labels, lang))
		.filter(Boolean)
		.join('');

	return wrapCvSheet(template, `${headerHtml}${body}`);
}
