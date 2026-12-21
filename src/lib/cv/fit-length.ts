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

type Limit = (typeof limits)[number];

function quantifiedOutcome(line: string): boolean {
	return (
		/\d/u.test(line) &&
		/\b(?:cut|redu[cz]\w*|improv\w*|aument\w*|melhor\w*|zero-downtime)\b/iu.test(line)
	);
}

function compactCopy(
	input: BuildCvInput,
	limit: Limit
): {
	profile: Profile;
	extraOutcomes: { roleIndex: number; bullet: string; priority: number }[];
} {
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
	const priority = (line: string) =>
		Math.min(4, score(line)) * 2 + (quantifiedOutcome(line) ? 7 : /\d/u.test(line) ? 1 : 0);
	const rankBullets = (bullets: string[]) =>
		bullets
			.filter(
				(bullet) => bullet.trim() && !/^\s*(?:stack|tecnologias|technologies)\s*:/iu.test(bullet)
			)
			.map((bullet) => ({ bullet, priority: priority(bullet) }))
			.sort((a, b) => b.priority - a.priority || a.bullet.length - b.bullet.length);
	const extraOutcomes: { roleIndex: number; bullet: string; priority: number }[] = [];
	const experience = p.experience.map((role, i) => {
		const max = i < 3 ? limit.recent : limit.older;
		const ranked = rankBullets(role.bullets);
		const bullets = ranked.slice(0, max).map(({ bullet }) => bullet);
		const additional = ranked
			.slice(max)
			.find(({ bullet }) => quantifiedOutcome(bullet) && !bullets.includes(bullet));
		// Try at most one additional original outcome per recent role, only at the tightest tier.
		if (i < 3 && limit.recent === 1 && additional) {
			extraOutcomes.push({ roleIndex: i, ...additional });
		}
		return { ...role, bullets };
	});
	// Select whole source lines and preserve their role association, employment timeline,
	// education rows, language levels, and all lookup/storage inputs.
	return {
		profile: {
			...p,
			experience,
			leadership: p.leadership?.map((role) => ({
				...role,
				bullets: rankBullets(role.bullets)
					.slice(0, 1)
					.map(({ bullet }) => bullet)
			})),
			education: p.education.map((education) => ({
				...education,
				details: education.details.slice(0, limit.educationDetails)
			})),
			skills: [...p.skills].sort((a, b) => score(b) - score(a)).slice(0, limit.skills)
		},
		extraOutcomes: extraOutcomes.sort(
			(a, b) => b.priority - a.priority || a.roleIndex - b.roleIndex
		)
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
		const { profile, extraOutcomes } = compactCopy(input, limit);
		const candidate = { ...input, profile };
		const html = buildCvHtml(candidate);
		if ((await layoutCvHtml(html)).pages.length > MAX_CV_PAGES) continue;
		for (const { roleIndex, bullet } of extraOutcomes) {
			const expanded = {
				...candidate,
				profile: {
					...profile,
					experience: profile.experience.map((role, i) =>
						i === roleIndex ? { ...role, bullets: [...role.bullets, bullet] } : role
					)
				}
			};
			const expandedHtml = buildCvHtml(expanded);
			if ((await layoutCvHtml(expandedHtml)).pages.length <= MAX_CV_PAGES)
				return { input: expanded, html: expandedHtml };
		}
		return { input: candidate, html };
	}
	return original;
}
