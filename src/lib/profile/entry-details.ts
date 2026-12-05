import type { Profile, ProfileEntryDetail, ProfileEntryKind } from '$lib/domain/profile';

export const SKILL_LEVELS = ['basic', 'intermediate', 'advanced', 'expert'] as const;
export const LANGUAGE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'native'] as const;

const labels = {
	en: {
		basic: 'Basic',
		intermediate: 'Intermediate',
		advanced: 'Advanced',
		expert: 'Expert',
		native: 'Native'
	},
	pt: {
		basic: 'Básico',
		intermediate: 'Intermediário',
		advanced: 'Avançado',
		expert: 'Especialista',
		native: 'Nativo'
	}
} as const;

export function entryKey(kind: ProfileEntryKind, input: string): string {
	const text = input.trim();
	return kind === 'links' ? text : text.toLowerCase();
}

export function levelLabel(label: string, lang: 'en' | 'pt') {
	const key = label.toLowerCase() as keyof (typeof labels)['en'];
	return Object.hasOwn(labels[lang], key) ? labels[lang][key] : label;
}

export function entryNotes(kind: ProfileEntryKind, details?: readonly ProfileEntryDetail[]) {
	return new Map((details ?? []).map(({ key, label }) => [entryKey(kind, key), label.trim()]));
}

export function profileEntryLines(profile: Profile, kind: ProfileEntryKind, lang: 'en' | 'pt') {
	const notes = entryNotes(kind, profile.entryDetails?.[kind]);
	return profile[kind].map((value) => {
		const note = notes.get(entryKey(kind, value));
		if (!note) return value;
		return kind === 'links' ? `${note} — ${value}` : `${value} (${levelLabel(note, lang)})`;
	});
}

/** Separate only unambiguous imported labels; everything else stays verbatim. */
export function legacyLanguage(value: string): { text: string; label: string } {
	const match = value.match(
		/^(.*?)\s*\((A[12]|B[12]|C[12]|native|nativo|nativa|[\p{L} ]{3,40} proficiency|intermediate|fluente)\)\s*$/iu
	);
	if (!match || !match[1].trim()) return { text: value, label: '' };
	const raw = match[2];
	const known = LANGUAGE_LEVELS.find((level) => level.toLowerCase() === raw.toLowerCase());
	return { text: match[1].trim(), label: known ?? (/^nativ[oa]$/i.test(raw) ? 'native' : raw) };
}

export function isWebLink(input: string): boolean {
	const text = input.trim();
	if (!text || /\s/.test(text)) return false;
	try {
		const url = new URL(text);
		return (
			(url.protocol === 'https:' || url.protocol === 'http:') &&
			Boolean(url.hostname) &&
			!url.username &&
			!url.password
		);
	} catch {
		return false;
	}
}
