import type { ApplicationLang } from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';

type Verdict = ApplicationLang | 'mixed' | 'unknown';

// Score ordinary connective words and common inflections, not names, technology
// names, or isolated keywords. Document headings are only a fallback.
const words = {
	en: new Set(
		'the and with for from into that through across within were was have has our their who which this these on by over under of to in as at an is are built led managed designed maintained delivered implemented developed improved reduced worked created supported using helped wrote responsible experience education skills languages summary employment certifications projects contact'.split(
			' '
		)
	),
	pt: new Set(
		'de da do das dos em para com pelo pela pelos pelas por uma um que como sobre entre nos nas aos às seu sua seus suas foram foi eram são mais este esta estes estas isso durante desde até ao e na no atuou atuacao desenvolveu implementou reduziu criou realizou gerenciou liderou entregou trabalhou construiu manteve experiencia formacao competencias idiomas resumo educacao certificacoes projetos contato'.split(
			' '
		)
	)
};
const headings = {
	en: /^(?:work experience|professional experience|experience|education(?: and training)?|technical skills|top skills|skills|language skills|languages|professional summary|summary|licenses and certifications|certifications|personal projects|contact)$/,
	pt: /^(?:experiencia(?: profissional)?|formacao(?: academica)?|educacao|competencias(?: tecnicas)?|principais competencias|habilidades|idiomas|linguas|resumo(?: profissional)?|licencas e certificacoes|certificacoes|projetos pessoais|contato)$/
};

function normalize(text: string) {
	return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

export function detectProfileLanguage(text: string): Verdict {
	const headingHits = { en: 0, pt: 0 };
	const distinctive = { en: new Set<string>(), pt: new Set<string>() };
	const proseHits = { en: 0, pt: 0 };
	for (const raw of text.slice(0, 120_000).split(/\r?\n/)) {
		const line = normalize(raw.trim()).replace(/:$/, '');
		if (!line) continue;
		if (headings.en.test(line)) {
			headingHits.en++;
			continue;
		}
		if (headings.pt.test(line)) {
			headingHits.pt++;
			continue;
		}
		// Contact lines and explicit columns carry names, not prose.
		if (line.includes('|') || /@|https?:\/\/|linkedin\.com|github\.com/.test(line)) continue;
		const tokens = line.match(/\p{L}+/gu) ?? [];
		if (tokens.length < 5) continue;
		const en = new Set(tokens.filter((word) => words.en.has(word)));
		const pt = new Set(tokens.filter((word) => words.pt.has(word)));
		en.forEach((word) => distinctive.en.add(word));
		pt.forEach((word) => distinctive.pt.add(word));
		if (en.size >= 3 && en.size >= 2 * pt.size) proseHits.en++;
		if (pt.size >= 3 && pt.size >= 2 * en.size) proseHits.pt++;
	}
	if (proseHits.en && proseHits.pt) return 'mixed';
	const en = distinctive.en.size;
	const pt = distinctive.pt.size;
	if (
		!proseHits.en &&
		!proseHits.pt &&
		en >= 5 &&
		pt >= 5 &&
		Math.max(en, pt) < 2 * Math.min(en, pt)
	)
		return 'mixed';
	if (proseHits.en || (en >= 3 && en >= 2 * pt)) return 'en';
	if (proseHits.pt || (pt >= 3 && pt >= 2 * en)) return 'pt';
	if (headingHits.en >= 2 && headingHits.pt === 0) return 'en';
	if (headingHits.pt >= 2 && headingHits.en === 0) return 'pt';
	return 'unknown';
}

export function detectMappedProfileLanguage(profile: Profile): Verdict {
	return detectProfileLanguage(
		[
			profile.identity.headline,
			profile.summary,
			...profile.experience.flatMap(({ title, bullets }) => [title, ...bullets]),
			...(profile.leadership ?? []).flatMap(({ title, bullets }) => [title, ...bullets]),
			...profile.education.flatMap(({ degree, details }) => [degree, ...details])
		]
			.filter(Boolean)
			.join('\n')
	);
}

export function profileLanguageBlock(text: string, target: unknown): Response | undefined {
	// Existing API consumers without a language target retain parse-only behavior.
	if (target !== 'en' && target !== 'pt') return;
	const detected = detectProfileLanguage(text);
	if (detected === target) return;
	const code =
		detected === 'mixed'
			? 'profile_language_mixed'
			: detected === 'unknown'
				? 'profile_language_unknown'
				: 'profile_language_mismatch';
	return Response.json({ ok: false, code, detectedLanguage: detected }, { status: 422 });
}
