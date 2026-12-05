import {
	PROFILE_REVIEW_SECTIONS,
	type ProfileReviewSection,
	type RawSource
} from '$lib/domain/profile';

/** Keys come from the deterministic CV heading parser, not free-form substring guesses. */
const aliases: Record<ProfileReviewSection, readonly string[]> = {
	identity: ['contact', 'contact details', 'contact information', 'contatos', 'dados de contato'],
	summary: [
		'summary',
		'professional summary',
		'profile',
		'about',
		'resumo',
		'resumo profissional',
		'objetivo'
	],
	experience: [
		'experience',
		'work experience',
		'employment',
		'professional experience',
		'experiencia profissional',
		'experiencia'
	],
	education: ['education', 'formacao academica', 'formacao', 'educacao', 'escolaridade'],
	skills: ['skills', 'technical skills', 'competencias tecnicas', 'competencias', 'habilidades'],
	languages: ['languages', 'idiomas', 'linguas'],
	certifications: ['certifications', 'certificados', 'certificacoes'],
	links: ['links']
};
const sectionByHeading = new Map(
	PROFILE_REVIEW_SECTIONS.flatMap((section) =>
		aliases[section].map((key) => [key, section] as const)
	)
);

/** A single heading cannot establish a relative order. Ignore empty headings. */
export function detectCvReviewSections(sections: ReadonlyMap<string, readonly string[]>) {
	const observed = new Set<ProfileReviewSection>();
	for (const [heading, lines] of sections) {
		const section = sectionByHeading.get(heading);
		if (section && lines.some((line) => line.trim())) observed.add(section);
	}
	return usableOrder([...observed]);
}

function usableOrder(order: readonly ProfileReviewSection[]) {
	const distinct = [...new Set(order)];
	return distinct.filter((section) => section !== 'identity').length >= 2 ? distinct : undefined;
}

export function resolveProfileReviewOrder(sources: readonly RawSource[]) {
	for (let i = sources.length - 1; i >= 0; i--) {
		const source = sources[i];
		if (source.kind === 'url') continue;
		const observed = usableOrder(source.cvSectionOrder ?? []);
		if (!observed) continue;
		const sections = observed.includes('identity')
			? [...observed]
			: ['identity' as const, ...observed];
		sections.push(...PROFILE_REVIEW_SECTIONS.filter((section) => !sections.includes(section)));
		return { sections, followsCv: true, sourceLabel: source.label };
	}
	return { sections: [...PROFILE_REVIEW_SECTIONS], followsCv: false, sourceLabel: undefined };
}
