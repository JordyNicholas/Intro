import type { Profile } from '$lib/domain/profile';
import { layoutCvHtml } from '$lib/export/pdf';
import { buildCvHtml, type BuildCvInput } from './build';
import { containsCvTerm, skillsInText } from './keywords';
import { MAX_CV_PAGES } from './length';

const limits = [
	{ recent: 3, older: 1, skills: 16, educationDetails: 1 },
	{ recent: 2, older: 1, skills: 12, educationDetails: 0 },
	{ recent: 1, older: 1, skills: 8, educationDetails: 0 }
] as const;

function compactCopy(input: BuildCvInput, limit: (typeof limits)[number]): Profile {
	const p = input.profile;
	const jobText = [
		input.job?.rawText,
		...(input.job?.keywords ?? []),
		...(input.jobSpec?.keywords ?? []),
		...(input.jobSpec?.mustHave ?? [])
	].join(' ');
	const terms = skillsInText(p.skills, jobText);
	const score = (text: string) =>
		terms.reduce((count, term) => count + Number(containsCvTerm(text, term)), 0);
	const selectBullets = (bullets: string[], max: number) =>
		bullets
			.filter(
				(bullet) => bullet.trim() && !/^\s*(?:stack|tecnologias|technologies)\s*:/iu.test(bullet)
			)
			.sort((a, b) => {
				const priority = (line: string) => {
					const hasOutcome =
						/\b(?:cut|redu[cz]\w*|improv\w*|aument\w*|melhor\w*|zero-downtime)\b/iu.test(line);
					return Math.min(4, score(line)) * 2 + (/\d/.test(line) ? (hasOutcome ? 7 : 1) : 0);
				};
				return priority(b) - priority(a) || a.length - b.length;
			})
			.slice(0, max);
	// Select whole source lines and preserve their role association, employment timeline,
	// education rows, language levels, and all lookup/storage inputs.
	return {
		...p,
		experience: p.experience.map((role, i) => ({
			...role,
			bullets: selectBullets(role.bullets, i < 3 ? limit.recent : limit.older)
		})),
		leadership: p.leadership?.map((role) => ({ ...role, bullets: selectBullets(role.bullets, 1) })),
		education: p.education.map((education) => ({
			...education,
			details: education.details.slice(0, limit.educationDetails)
		})),
		skills: [...p.skills].sort((a, b) => score(b) - score(a)).slice(0, limit.skills)
	};
}

/** Pick the least reduced draft that fits. Never mutate the profile or truncate a rendered page. */
export async function fitCvDraft(
	input: BuildCvInput
): Promise<{ input: BuildCvInput; html: string }> {
	const original = { input, html: buildCvHtml(input) };
	if (input.template.kind !== 'curated') return original;
	if ((await layoutCvHtml(original.html)).pages.length <= MAX_CV_PAGES) return original;
	for (const limit of limits) {
		const candidate = { ...input, profile: compactCopy(input, limit) };
		const html = buildCvHtml(candidate);
		if ((await layoutCvHtml(html)).pages.length <= MAX_CV_PAGES) return { input: candidate, html };
	}
	return original;
}
