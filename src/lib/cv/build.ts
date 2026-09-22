import type { JobTarget } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { CvSectionId, CvTemplate } from '$lib/domain/template';
import { ALL_SECTIONS } from '$lib/domain/template';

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
	if (style === 'accent') {
		return `<h2 style="color:#1e4d6b;font-size:12pt;margin:1.1em 0 0.35em;letter-spacing:0.04em;text-transform:uppercase">${escapeHtml(label)}</h2>`;
	}
	if (style === 'ruled') {
		return `<h2 style="font-size:12pt;margin:1.1em 0 0.35em;border-bottom:1px solid #cfc6b6;padding-bottom:0.2em;letter-spacing:0.04em;text-transform:uppercase">${escapeHtml(label)}</h2>`;
	}
	return `<h2 style="font-size:12pt;margin:1.1em 0 0.35em;letter-spacing:0.04em;text-transform:uppercase">${escapeHtml(label)}</h2>`;
}

function densityStyle(density: CvTemplate['density']): string {
	if (density === 'compact') return 'font-size:10pt;line-height:1.35';
	if (density === 'air') return 'font-size:11.5pt;line-height:1.55';
	return 'font-size:11pt;line-height:1.45';
}

function scoreBullet(bullet: string, job: JobTarget | null): number {
	if (!job?.keywords.length) return 0;
	const lower = bullet.toLowerCase();
	return job.keywords.reduce((n, k) => (lower.includes(k.toLowerCase()) ? n + 1 : n), 0);
}

/** Reorder experience bullets / skills by job keyword overlap — never invents text. */
export function emphasizeProfileForJob(profile: Profile, job: JobTarget | null): Profile {
	if (!job) return profile;
	return {
		...profile,
		experience: profile.experience.map((exp) => ({
			...exp,
			bullets: [...exp.bullets].sort((a, b) => scoreBullet(b, job) - scoreBullet(a, job))
		})),
		leadership: (profile.leadership ?? []).map((exp) => ({
			...exp,
			bullets: [...exp.bullets].sort((a, b) => scoreBullet(b, job) - scoreBullet(a, job))
		})),
		skills: [...profile.skills].sort((a, b) => scoreBullet(b, job) - scoreBullet(a, job))
	};
}

/**
 * Skills may be flat ("TypeScript") or categorized ("Linguagens: PHP, JS").
 * BR estratégico / Europass prefer category lines when present.
 */
export function renderSkillsHtml(skills: string[], categorized: boolean): string {
	if (!skills.length) return '';
	const looksCategorized = skills.some((s) => /^[^:]{2,40}:\s*.+/.test(s));
	if (categorized || looksCategorized) {
		return skills
			.map((s) => {
				const m = s.match(/^([^:]{2,40}):\s*(.+)$/);
				if (m) {
					return `<p style="margin:0.25em 0"><strong>${escapeHtml(m[1]!)}:</strong> ${escapeHtml(m[2]!)}</p>`;
				}
				return `<p style="margin:0.25em 0">${escapeHtml(s)}</p>`;
			})
			.join('');
	}
	return `<p>${escapeHtml(skills.join(' · '))}</p>`;
}

function experienceBlock(
	exp: Profile['experience'][number],
	layout: CvTemplate['layout']
): string {
	const company = clean(exp.company);
	const title = clean(exp.title);
	const when = [clean(exp.start), clean(exp.end)].filter(Boolean).join(' – ');
	const loc = clean(exp.location);
	const bullets = exp.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('');
	const list = bullets
		? `<ul style="margin:0.2em 0 0.6em;padding-left:1.2em">${bullets}</ul>`
		: '';

	if (layout === 'br-strategic') {
		const parts = [
			company ? `<strong>${escapeHtml(company)}</strong>` : '',
			loc ? `<span style="color:#5a6574">${escapeHtml(loc)}</span>` : '',
			title ? escapeHtml(title) : '',
			when ? `<span style="color:#5a6574">${escapeHtml(when)}</span>` : ''
		].filter(Boolean);
		return `<p style="margin:0.7em 0 0.15em">${parts.join('<br>')}</p>${list}`;
	}

	const headline = [title, company].filter(Boolean).join(' · ');
	const meta = [when, loc].filter(Boolean).join(' · ');
	return `<p style="margin:0.6em 0 0.15em"><strong>${escapeHtml(headline || 'Role')}</strong>${
		meta ? `<br><span style="color:#5a6574">${escapeHtml(meta)}</span>` : ''
	}</p>${list}`;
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

function sectionHtml(
	id: CvSectionId,
	profile: Profile,
	template: CvTemplate,
	labels: Record<CvSectionId, string>
): string {
	const h = (label: string) => heading(label, template.headingStyle);
	const layout = template.layout ?? 'us-classic';

	switch (id) {
		case 'summary': {
			const summary = clean(profile.summary);
			if (!summary) return '';
			return `${h(labels.summary)}<p>${escapeHtml(summary)}</p>`;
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
							when ? `<span style="color:#5a6574">${escapeHtml(when)}</span>` : ''
						].filter(Boolean);
						return `<p style="margin:0.6em 0 0.15em">${lines.join('<br>') || '<strong>Educação</strong>'}</p>${
							details ? `<ul style="margin:0.2em 0 0.6em;padding-left:1.2em">${details}</ul>` : ''
						}`;
					}
					const title = [clean(ed.degree), clean(ed.school)].filter(Boolean).join(' · ');
					const when = [clean(ed.start), clean(ed.end)].filter(Boolean).join(' – ');
					const details = ed.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
					return `<p style="margin:0.6em 0 0.15em"><strong>${escapeHtml(title || 'Education')}</strong>${
						when ? `<br><span style="color:#5a6574">${escapeHtml(when)}</span>` : ''
					}</p>${details ? `<ul style="margin:0.2em 0 0.6em;padding-left:1.2em">${details}</ul>` : ''}`;
				})
				.join('');
			return `${h(labels.education)}${blocks}`;
		}
		case 'skills': {
			if (!profile.skills.length) return '';
			const categorized = layout === 'br-strategic' || layout === 'europass';
			return `${h(labels.skills)}${renderSkillsHtml(profile.skills, categorized)}`;
		}
		case 'languages': {
			if (!profile.languages.length) return '';
			return `${h(labels.languages)}<p>${escapeHtml(profile.languages.join(' · '))}</p>`;
		}
		case 'links': {
			if (!profile.links.length) return '';
			return `${h(labels.links)}<p>${profile.links.map((l) => escapeHtml(l)).join('<br>')}</p>`;
		}
	}
}

export type BuildCvInput = {
	profile: Profile;
	template: CvTemplate;
	job?: JobTarget | null;
	lang?: 'en' | 'pt';
	sectionOrder?: CvSectionId[];
};

/**
 * Deterministic CV HTML from Profile + template section order only.
 * Never invents employers, dates, metrics, or leadership entries.
 */
export function buildCvHtml(input: BuildCvInput): string {
	const { template, job = null } = input;
	const lang: 'en' | 'pt' = input.lang ?? template.defaultLang ?? 'en';
	const profile = emphasizeProfileForJob(input.profile, job);
	const order =
		input.sectionOrder?.length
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
		[clean(id.email), clean(id.phone), clean(id.location)].filter(Boolean).join(contactSep)
	].filter(Boolean);

	const body = order
		.map((sid) => sectionHtml(sid, profile, template, labels))
		.filter(Boolean)
		.join('');

	return `<div style="${densityStyle(template.density)}"><p style="margin:0 0 0.8em">${headerBits.map(escapeHtml).join('<br>')}</p>${body}</div>`;
}
