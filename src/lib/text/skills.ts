/**
 * Skill lines stay `Category: a, b`. A category label must not glue onto the
 * previous item when a parser joins lines and then splits only on commas.
 */

export const SKILL_CATEGORY_LABELS = [
	'ferramentas e plataformas',
	'frameworks e bibliotecas',
	'bancos de dados',
	'banco de dados',
	'tecnologias',
	'metodologias',
	'linguagens',
	'frameworks',
	'ferramentas',
	'aws sdk',
	'cloud'
].sort((a, b) => b.length - a.length);

function splitGlued(skill: string): string[] {
	if (skill.includes(':')) return [skill];
	const lower = skill.toLowerCase();
	let at = -1;
	let label = '';
	for (const candidate of SKILL_CATEGORY_LABELS) {
		const idx = lower.indexOf(candidate);
		if (idx <= 0) continue;
		const boundary = lower[idx - 1];
		if (boundary !== ' ' && boundary !== '\t') continue;
		const after = lower[idx + candidate.length] ?? '';
		if (after && /[\p{L}\d]/u.test(after)) continue;
		if (at < 0 || idx < at || (idx === at && candidate.length > label.length)) {
			at = idx;
			label = candidate;
		}
	}
	if (at < 0 || !label) return [skill];
	const before = skill
		.slice(0, at)
		.trim()
		.replace(/[,;·•|]+$/u, '')
		.trim();
	const pretty = skill.slice(at, at + label.length);
	const after = skill
		.slice(at + label.length)
		.trim()
		.replace(/^[,;·•|]+/u, '')
		.trim();
	const category = after ? `${pretty}: ${after}` : pretty;
	const head = before ? unglueSkillCategories([before]) : [];
	return [...head, category];
}

/** Separate a category label that was glued onto the previous skill. */
export function unglueSkillCategories(skills: string[]): string[] {
	const out: string[] = [];
	for (const skill of skills) {
		const text = skill.trim();
		if (!text) continue;
		out.push(...splitGlued(text));
	}
	return out;
}
