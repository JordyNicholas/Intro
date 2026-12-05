export const MIN_CITY_QUERY = 3;
export const MAX_CITY_QUERY = 80;
const MAX_RESPONSE_BYTES = 96 * 1024;
const MAX_RESULTS = 6;
const placeLayers = ['city', 'locality', 'state', 'country'] as const;

export function cityQuery(value: unknown): string | undefined {
	if (typeof value !== 'string' || value.length > MAX_CITY_QUERY * 2) return;
	const query = value.trim().replace(/\s+/g, ' ');
	if (
		query.length < MIN_CITY_QUERY ||
		query.length > MAX_CITY_QUERY ||
		!/^\p{L}[\p{L}\p{M} .,'’()–-]*$/u.test(query)
	)
		return;
	return query;
}

/** Only a deployment-configured endpoint may receive city queries. */
export function photonEndpoint(config: string | undefined): URL | undefined {
	if (!config?.trim()) return;
	try {
		const url = new URL(config.trim());
		if (url.username || url.password || url.search || url.hash) return;
		const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
		if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback)) return;
		const path = url.pathname.replace(/\/+$/, '');
		url.pathname = path.endsWith('/api') ? path : path + '/api';
		return url;
	} catch {
		return;
	}
}

function field(value: unknown): string | undefined {
	if (typeof value !== 'string') return;
	const clean = value.replace(/\p{Cc}/gu, ' ').trim();
	return clean && clean.length <= 100 ? clean : undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

/** Keep only human-readable geographic labels. Never persist coordinates or provider IDs. */
export function photonLabels(payload: unknown): string[] {
	const features = record(payload)?.features;
	if (!Array.isArray(features)) return [];
	const labels = new Set<string>();
	for (const item of features.slice(0, MAX_RESULTS * 3)) {
		const props = record(record(item)?.properties);
		const type = field(props?.type);
		if (!props || !type || !placeLayers.some((layer) => layer === type)) continue;
		const name = field(props.name);
		if (!name) continue;
		const parts = [name, field(props.city), field(props.state), field(props.country)];
		const unique = new Map<string, string>();
		for (const part of parts)
			if (part && !unique.has(part.toLowerCase())) unique.set(part.toLowerCase(), part);
		labels.add([...unique.values()].join(', '));
		if (labels.size === MAX_RESULTS) break;
	}
	return [...labels];
}

export async function readLocationJson(
	message: Pick<Request | Response, 'body'>,
	maxBytes: number
): Promise<unknown> {
	const reader = message.body?.getReader();
	if (!reader) return;
	let bytes = 0;
	let text = '';
	const decoder = new TextDecoder();
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) return JSON.parse(text + decoder.decode()) as unknown;
			bytes += value.byteLength;
			if (bytes > maxBytes) {
				await reader.cancel();
				throw new Error('Location response too large');
			}
			text += decoder.decode(value, { stream: true });
		}
	} finally {
		reader.releaseLock();
	}
}

export async function searchPhoton(
	endpoint: URL,
	query: string,
	lang: 'en' | 'pt',
	signal: AbortSignal,
	request = fetch
): Promise<string[]> {
	const url = new URL(endpoint);
	url.searchParams.set('q', query);
	url.searchParams.set('limit', String(MAX_RESULTS));
	if (lang === 'en') url.searchParams.set('lang', 'en');
	for (const layer of placeLayers) url.searchParams.append('layer', layer);
	const response = await request(url, {
		signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
		redirect: 'error',
		credentials: 'omit',
		headers: { Accept: 'application/geo+json, application/json' }
	});
	if (!response.ok) throw new Error('Location service unavailable');
	return photonLabels(await readLocationJson(response, MAX_RESPONSE_BYTES));
}
