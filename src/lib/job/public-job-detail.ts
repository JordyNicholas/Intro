import * as v from 'valibot';
import { boundedResponseText } from './bounded-response-text';
import { hasJobDescriptionEvidence } from './description-evidence';
import { postingIdentity } from './posting-identity';
import type { PageFetchFailure } from './fetch-page';

const MAX_DETAIL_BYTES = 2 * 1024 * 1024;
// Reserve up to five seconds of the ordinary 12s intake deadline for HTML recovery.
const DETAIL_TIMEOUT_MS = 7_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DetailRequest = {
	kind: 'greenhouse' | 'lever';
	id: string;
	tenant: string;
	identity: string;
	endpoint: string;
};

/** Construct only documented single-posting endpoints. No supplied query or credential is forwarded. */
export function publicDetailRequest(input: string): DetailRequest | undefined {
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
	const identity = postingIdentity(input);
	if (!identity) return undefined;
	const parts = url.pathname.split('/').filter(Boolean);
	const [tenant, second, third] = parts;
	if (!tenant || !/^[a-zA-Z0-9_-]{1,100}$/.test(tenant)) return undefined;
	const host = url.hostname.toLowerCase();
	if (
		(host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') &&
		parts.length === 3 &&
		second === 'jobs' &&
		/^\d{1,16}$/.test(third ?? '') &&
		Number.isSafeInteger(Number(third))
	) {
		return {
			kind: 'greenhouse',
			id: third!,
			tenant,
			identity,
			endpoint: `https://boards-api.greenhouse.io/v1/boards/${tenant}/jobs/${third}`
		};
	}
	// Greenhouse's documented global detail API does not establish EU routing.
	// Leave unqualified regions on the existing reader rather than guess.
	if (
		(host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') &&
		second &&
		UUID.test(second) &&
		parts.length === 2
	) {
		const api = host === 'jobs.eu.lever.co' ? 'api.eu.lever.co' : 'api.lever.co';
		return {
			kind: 'lever',
			id: second.toLowerCase(),
			tenant,
			identity,
			endpoint: `https://${api}/v0/postings/${tenant}/${second}`
		};
	}
	return undefined;
}

const entities: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	ndash: '–',
	mdash: '—',
	rsquo: '’',
	lsquo: '‘',
	ldquo: '“',
	rdquo: '”',
	bull: '•',
	middot: '·',
	hellip: '…',
	eacute: 'é',
	agrave: 'à',
	acirc: 'â',
	ecirc: 'ê',
	icirc: 'î',
	iacute: 'í',
	oacute: 'ó',
	ocirc: 'ô',
	uacute: 'ú',
	uuml: 'ü',
	auml: 'ä',
	ouml: 'ö',
	ntilde: 'ñ',
	iexcl: '¡',
	iquest: '¿',
	aacute: 'á',
	atilde: 'ã',
	ccedil: 'ç',
	otilde: 'õ'
};
function decodeEntities(input: string): string {
	return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (raw, key: string) => {
		if (key.startsWith('#')) {
			const value = /^#x/i.test(key)
				? Number.parseInt(key.slice(2), 16)
				: Number.parseInt(key.slice(1), 10);
			return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff)
				? String.fromCodePoint(value)
				: raw;
		}
		const decoded = Object.hasOwn(entities, key.toLowerCase())
			? entities[key.toLowerCase()]
			: undefined;
		return decoded && /^[A-Z]/.test(key) && /\p{L}/u.test(decoded)
			? decoded.toUpperCase()
			: (decoded ?? raw);
	});
}

/**
 * The APIs return description fragments, not a full page. Preserve inline
 * words in the same bullet; headings and list boundaries remain structural.
 * The empty Markdown heading marks the end of a list, not a source claim.
 */
export function detailHtmlToText(input: string): string {
	let html = input;
	for (let i = 0; i < 2 && !/<[a-z][^>]*>/i.test(html) && /&(?:amp;)?lt;/i.test(html); i++)
		html = decodeEntities(html);
	html = html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
	const tag = /<(?:[^>"']|"[^"]*"|'[^']*')*>/g;
	let index = 0,
		depth = 0,
		inItem = false,
		out = '';
	for (const match of html.matchAll(tag)) {
		out += html.slice(index, match.index);
		const name = match[0].match(/^<\s*(\/?)([a-z0-9]+)/i);
		index = match.index + match[0].length;
		if (!name) continue;
		const closing = name[1] === '/',
			element = name[2]!.toLowerCase();
		if (element === 'ul' || element === 'ol') {
			if (closing) {
				depth = Math.max(0, depth - 1);
				if (!depth) {
					inItem = false;
					out += '\n##\n';
				}
			} else {
				depth++;
				out += '\n';
			}
		} else if (element === 'li') {
			inItem = !closing;
			out += closing ? '\n' : '\n- ';
		} else if (/^h[1-6]$/.test(element)) {
			out += closing ? '\n' : '\n## ';
		} else if (
			['p', 'div', 'br', 'section', 'article', 'blockquote', 'tr', 'td', 'hr'].includes(element)
		)
			out += inItem ? ' ' : '\n';
	}
	out += html.slice(index);
	return decodeEntities(out)
		.split(/\r?\n/)
		.map((line) => line.replace(/\s+/g, ' ').trim())
		.filter(Boolean)
		.join('\n');
}

const GreenhouseSchema = v.object({
	id: v.number(),
	absolute_url: v.string(),
	title: v.string(),
	content: v.string(),
	company_name: v.nullish(v.string()),
	location: v.nullish(v.object({ name: v.string() }))
});
const LeverSchema = v.object({
	id: v.string(),
	hostedUrl: v.string(),
	text: v.string(),
	description: v.optional(v.string()),
	descriptionPlain: v.optional(v.string()),
	lists: v.array(v.object({ text: v.string(), content: v.string() })),
	additional: v.optional(v.string()),
	categories: v.optional(v.object({ location: v.nullish(v.string()) }))
});
export type VerifiedJobDetailFields = {
	jobTitle: string;
	companyName?: string;
	location?: string;
	locationConflict?: boolean;
};
type DetailSuccess = {
	ok: true;
	text: string;
	finalUrl: string;
	detailFields: VerifiedJobDetailFields;
};
type DetailResult = DetailSuccess | PageFetchFailure;

function mismatch(): PageFetchFailure {
	return {
		ok: false,
		code: 'posting_mismatch',
		message: 'The returned vacancy did not match the requested job. Paste its description instead.'
	};
}
function empty(): PageFetchFailure {
	return {
		ok: false,
		code: 'empty_text',
		message: 'The board did not provide a usable job description. Paste the relevant text instead.'
	};
}
function label(value: string): string {
	return decodeEntities(value).replace(/\s+/g, ' ').trim();
}

function verifiedLocation(metadata: string | null | undefined, ...sources: string[]) {
	const locations = [
		metadata ? label(metadata) : '',
		...sources.flatMap((source) =>
			[...source.matchAll(/^[ \t]*Location[ \t]*:[ \t]*([^\n]+)$/gim)].map((m) => label(m[1]!))
		)
	].filter(Boolean);
	const locationConflict = new Set(locations.map((value) => value.toLowerCase())).size > 1;
	return {
		location: locationConflict ? undefined : locations[0],
		locationConflict: locationConflict || undefined
	};
}

/**
 * Undefined means no supported detail endpoint or malformed/unavailable data
 * (ordinary HTML recovery may still be useful). An explicit identity mismatch,
 * refusal or removed posting is terminal, preserving the paste fallback.
 */
export async function readPublicJobDetail(
	url: string,
	signal: AbortSignal
): Promise<DetailResult | undefined> {
	const request = publicDetailRequest(url);
	if (!request) return undefined;
	const detail = new AbortController();
	const timer = setTimeout(() => detail.abort(), DETAIL_TIMEOUT_MS);
	const combined = AbortSignal.any([signal, detail.signal]);
	try {
		return await readDetail(request, url, combined);
	} catch (error) {
		if (signal.aborted) throw error;
		if (detail.signal.aborted) return undefined;
		throw error;
	} finally {
		clearTimeout(timer);
	}
}

async function readDetail(
	request: DetailRequest,
	url: string,
	signal: AbortSignal
): Promise<DetailResult | undefined> {
	let response: Response;
	try {
		response = await fetch(request.endpoint, {
			method: 'GET',
			redirect: 'manual',
			credentials: 'omit',
			signal,
			headers: { accept: 'application/json', 'user-agent': 'IntroJobIngest/0.1' }
		});
	} catch (error) {
		if (signal.aborted) throw error;
		return undefined;
	}
	if (!response.ok) {
		await response.body?.cancel().catch(() => undefined);
		if (response.status >= 300 && response.status < 400) return mismatch();
		if (response.status >= 400 && response.status < 500)
			return {
				ok: false,
				code: 'fetch_failed',
				message: `The public job board could not provide that posting (${response.status}). Paste its description instead.`
			};
		return undefined;
	}
	let data: unknown;
	const body = await boundedResponseText(response, MAX_DETAIL_BYTES, signal);
	try {
		data = JSON.parse(body);
	} catch {
		if (
			/\b(?:captcha|access denied|verify (?:that )?you are human|sign in to continue)\b/i.test(body)
		) {
			return {
				ok: false,
				code: 'fetch_failed',
				message: 'The public job board restricted access. Paste the job description instead.'
			};
		}
		return undefined;
	}
	const record =
		data && typeof data === 'object' && !Array.isArray(data)
			? (data as Record<string, unknown>)
			: undefined;
	if (record) {
		if (
			(typeof record.id === 'string' || typeof record.id === 'number') &&
			String(record.id).toLowerCase() !== request.id
		)
			return mismatch();
		const hostedUrl = request.kind === 'greenhouse' ? record.absolute_url : record.hostedUrl;
		if (typeof hostedUrl === 'string') {
			const hosted = postingIdentity(hostedUrl);
			if (hosted && hosted !== request.identity) return mismatch();
		}
	}
	let text: string;
	let detailFields: VerifiedJobDetailFields;
	if (request.kind === 'greenhouse') {
		const parsed = v.safeParse(GreenhouseSchema, data);
		if (!parsed.success) return undefined;
		const item = parsed.output;
		if (!Number.isSafeInteger(item.id) || String(item.id) !== request.id) return mismatch();
		const hosted = postingIdentity(item.absolute_url);
		// Greenhouse can use a custom employer canonical URL. If not a verified
		// board identity, use the original detail HTML, never fetch that alternate.
		if (!hosted) return undefined;
		if (hosted !== request.identity) return mismatch();
		const content = detailHtmlToText(item.content);
		if (!label(item.title) || !hasJobDescriptionEvidence(content)) return empty();
		detailFields = {
			jobTitle: label(item.title),
			companyName: item.company_name ? label(item.company_name) || undefined : undefined,
			...verifiedLocation(item.location?.name, content)
		};
		text = [
			`Job title: ${label(item.title)}`,
			item.company_name && `Company: ${label(item.company_name)}`,
			detailFields.location && `Location: ${detailFields.location}`,
			'',
			content
		]
			.filter((x) => x != null)
			.join('\n');
	} else {
		const parsed = v.safeParse(LeverSchema, data);
		if (!parsed.success) return undefined;
		const item = parsed.output;
		if (
			item.id.toLowerCase() !== request.id ||
			postingIdentity(item.hostedUrl) !== request.identity
		)
			return mismatch();
		const sections = item.lists.map(
			({ text, content }) => `## ${label(text)}\n${detailHtmlToText(content)}`
		);
		// Category location and description may conflict; leave category
		// metadata out rather than promote one to a new source claim.
		const description = item.description
			? detailHtmlToText(item.description)
			: (item.descriptionPlain?.trim() ?? '');
		const content = [
			description,
			...sections,
			item.additional && `##\n${detailHtmlToText(item.additional)}`
		]
			.filter(Boolean)
			.join('\n\n');
		if (!label(item.text) || !hasJobDescriptionEvidence(content)) return empty();
		const location = verifiedLocation(
			item.categories?.location,
			content,
			item.descriptionPlain ?? ''
		);
		// No Lever company name field: only adopt an explicit source label or an
		// exact board token in an employer heading. Otherwise leave it for review.
		const companies = [...content.matchAll(/^Company:[ \t]*([^\n]+)$/gim)].map((m) => label(m[1]!));
		const tokenMatch = content.match(
			new RegExp(`(?:\\bat |\\babout )(${request.tenant})(?=[\\s.,:!?]|$)`, 'i')
		)?.[1];
		const companyName =
			new Set(companies.map((value) => value.toLowerCase())).size === 1
				? companies[0]
				: companies.length === 0
					? tokenMatch
					: undefined;
		detailFields = {
			jobTitle: label(item.text),
			companyName,
			...location
		};
		text = [
			`Job title: ${detailFields.jobTitle}`,
			detailFields.companyName && `Company: ${detailFields.companyName}`,
			'',
			content
		]
			.filter((x) => x != null)
			.join('\n');
	}
	return { ok: true, text, finalUrl: url, detailFields };
}
