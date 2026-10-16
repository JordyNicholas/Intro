export type CliModelOption = { id: string; label: string; note?: string };

export const CLI_MODEL_PAGE_SIZE = 8;

export type CliModelSort =
	| 'cli' // order returned by agent --list-models
	| 'name-asc'
	| 'name-desc'
	| 'id-asc'
	| 'id-desc'
	| 'family';

export const CLI_MODEL_SORT_OPTIONS: { id: CliModelSort; label: string }[] = [
	{ id: 'cli', label: 'CLI order' },
	{ id: 'name-asc', label: 'Name A–Z' },
	{ id: 'name-desc', label: 'Name Z–A' },
	{ id: 'id-asc', label: 'Id A–Z' },
	{ id: 'id-desc', label: 'Id Z–A' },
	{ id: 'family', label: 'By family' }
];

/** Rough family bucket from model id (claude / gpt / gemini / composer / …). */
export function cliModelFamily(id: string): string {
	const lower = id.toLowerCase();
	if (lower === 'auto' || lower.startsWith('auto-')) return 'auto';
	if (lower.includes('composer')) return 'composer';
	if (
		lower.includes('claude') ||
		lower.includes('sonnet') ||
		lower.includes('opus') ||
		lower.includes('haiku')
	)
		return 'claude';
	if (
		lower.includes('gpt') ||
		lower.startsWith('o1') ||
		lower.startsWith('o3') ||
		lower.startsWith('o4')
	)
		return 'openai';
	if (lower.includes('gemini') || lower.includes('gemma')) return 'google';
	if (lower.includes('grok')) return 'xai';
	if (lower.includes('deepseek')) return 'deepseek';
	if (lower.includes('mistral') || lower.includes('mixtral') || lower.includes('codestral'))
		return 'mistral';
	if (lower.includes('llama') || lower.includes('meta-')) return 'meta';
	const head = lower.split(/[-_/]/)[0] ?? lower;
	return head || 'other';
}

const FAMILY_ORDER = [
	'auto',
	'composer',
	'claude',
	'openai',
	'google',
	'xai',
	'deepseek',
	'mistral',
	'meta',
	'other'
];

function familyRank(family: string): number {
	const idx = FAMILY_ORDER.indexOf(family);
	return idx === -1 ? FAMILY_ORDER.length : idx;
}

function cmpStr(a: string, b: string): number {
	return a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
}

/** Case-insensitive match on id or label. */
export function filterCliModels<T extends { id: string; label: string }>(
	models: T[],
	query: string
): T[] {
	const q = query.trim().toLowerCase();
	if (!q) return models;
	return models.filter((m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q));
}

export function sortCliModels<T extends { id: string; label: string }>(
	models: T[],
	sort: CliModelSort
): T[] {
	if (sort === 'cli') return models;
	const copy = [...models];
	copy.sort((a, b) => {
		switch (sort) {
			case 'name-asc':
				return cmpStr(a.label, b.label) || cmpStr(a.id, b.id);
			case 'name-desc':
				return cmpStr(b.label, a.label) || cmpStr(b.id, a.id);
			case 'id-asc':
				return cmpStr(a.id, b.id);
			case 'id-desc':
				return cmpStr(b.id, a.id);
			case 'family': {
				const fa = cliModelFamily(a.id);
				const fb = cliModelFamily(b.id);
				return familyRank(fa) - familyRank(fb) || cmpStr(a.label, b.label) || cmpStr(a.id, b.id);
			}
			default:
				return 0;
		}
	});
	return copy;
}

export function paginateCliModels<T>(
	models: T[],
	page: number,
	pageSize: number = CLI_MODEL_PAGE_SIZE
): { items: T[]; page: number; pageCount: number; total: number } {
	const total = models.length;
	const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
	const safePage = Math.min(Math.max(0, page), pageCount - 1);
	const start = safePage * pageSize;
	return {
		items: models.slice(start, start + pageSize),
		page: safePage,
		pageCount,
		total
	};
}

export function prepareCliModelList<T extends { id: string; label: string }>(
	models: T[],
	query: string,
	sort: CliModelSort,
	page: number,
	pageSize: number = CLI_MODEL_PAGE_SIZE
) {
	const filtered = filterCliModels(models, query);
	const sorted = sortCliModels(filtered, sort);
	return { filtered, sorted, ...paginateCliModels(sorted, page, pageSize) };
}
