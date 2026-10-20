import { foldToken } from '$lib/text/fold';

const PT_MARKERS = [
	'que',
	'para',
	'com',
	'uma',
	'nao',
	'dos',
	'das',
	'pela',
	'pelo',
	'como',
	'mais',
	'tambem',
	'sobre',
	'formacao',
	'competencias',
	'experiencia',
	'idiomas',
	'resumo',
	'lideranca',
	'nativo',
	'presente',
	'estagiaria',
	'desenvolvedora',
	'licenciatura',
	'apoiou',
	'documentacao',
	'analista',
	'transicao',
	'professor',
	'professora',
	'matematica',
	'equipa',
	'leccionou',
	'trabalhos',
	'calendario'
];

const EN_MARKERS = [
	'the',
	'and',
	'with',
	'for',
	'from',
	'that',
	'this',
	'their',
	'experience',
	'education',
	'skills',
	'languages',
	'summary',
	'leadership',
	'built',
	'owned',
	'mentored',
	'engineer',
	'present',
	'shipped',
	'reduced'
];

function words(text: string): string[] {
	return foldToken(text.toLowerCase())
		.replace(/[^a-z0-9]+/g, ' ')
		.split(/\s+/)
		.filter((w) => w.length >= 2);
}

function score(tokens: string[], markers: string[]): number {
	const set = new Set(markers);
	return tokens.reduce((n, t) => n + (set.has(t) ? 1 : 0), 0);
}

/**
 * Deterministic pt/en heuristic for eval only. Tech tokens (TypeScript, SQL)
 * are ignored; only function words and typical CV headings count.
 */
export function detectLang(text: string): 'en' | 'pt' | 'undetermined' {
	const tokens = words(text);
	if (tokens.length < 4) return 'undetermined';
	const pt = score(tokens, PT_MARKERS);
	const en = score(tokens, EN_MARKERS);
	if (pt === 0 && en === 0) return 'undetermined';
	if (pt >= en + 1) return 'pt';
	if (en >= pt + 1) return 'en';
	return 'undetermined';
}

export function langMismatch(text: string, expected: 'en' | 'pt'): boolean {
	const detected = detectLang(text);
	return detected !== 'undetermined' && detected !== expected;
}
