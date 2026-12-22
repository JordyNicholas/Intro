import type { EmbeddedOrg } from '$lib/job/extract';
import { hasJobDescriptionEvidence } from '$lib/job/description-evidence';
import { postingIdentity, postingRedirectMismatch } from './posting-identity';
import { readPublicJobDetail, type VerifiedJobDetailFields } from './public-job-detail';
import { boundedResponseText, ResponseTooLargeError } from './bounded-response-text';
import {
	publicFetch,
	validatePublicUrl,
	UnsafePublicUrlError,
	PublicProxyUnavailableError
} from './public-http';

const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_SCRIPT_BYTES = 400_000;

function stripHtml(html: string): string {
	return html
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
		.replace(/<[^>]+>/g, '\n')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function collectOrg(node: unknown, into: EmbeddedOrg): void {
	if (Array.isArray(node)) {
		for (const item of node) collectOrg(item, into);
		return;
	}
	const record = asRecord(node);
	if (!record) return;
	if (Array.isArray(record['@graph'])) collectOrg(record['@graph'], into);
	const type = String(record['@type'] ?? '');
	const name = typeof record.name === 'string' ? record.name.trim() : '';
	const description =
		typeof record.description === 'string'
			? stripHtml(record.description).replace(/\s+/g, ' ').trim()
			: '';
	const address = asRecord(record.address);
	const locality =
		address && typeof address.addressLocality === 'string' ? address.addressLocality.trim() : '';
	const orgLike = /organization|localbusiness|corporation|ngo/i.test(type);
	if (orgLike || (name && description)) {
		if (name && !into.name) into.name = name;
		if (description && !into.description) into.description = description;
		if (locality && !into.locality) into.locality = locality;
	} else if (locality && !into.locality && name) {
		into.name = into.name || name;
		into.locality = locality;
	}
}

function* jsonLdFromHtml(html: string): Generator<unknown> {
	for (const match of html.matchAll(
		/<script\b[^>]*\stype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi
	)) {
		try {
			yield JSON.parse(match[1] ?? '');
		} catch {
			/* An invalid block does not prevent reading other blocks or the visible page. */
		}
	}
}

export function embeddedOrgFromHtml(html: string): EmbeddedOrg | undefined {
	const into: EmbeddedOrg = {};
	for (const block of jsonLdFromHtml(html)) collectOrg(block, into);
	if (!into.name && !into.description && !into.locality) return undefined;
	return into;
}

function singleLine(value: unknown): string {
	return typeof value === 'string' ? stripHtml(value).replace(/\s+/g, ' ').trim() : '';
}

type StructuredPosting = { title: string; company: string; description: string; identity?: string };
type PostingFailureCode = 'ambiguous_posting' | 'posting_mismatch';
type StructuredJobRead =
	{ kind: 'none' } | { kind: 'found'; text: string } | { kind: PostingFailureCode };

function metadataIdentity(entry: Record<string, unknown>, base?: string): string | undefined {
	const raw =
		entry.url ??
		(typeof entry.mainEntityOfPage === 'string'
			? entry.mainEntityOfPage
			: asRecord(entry.mainEntityOfPage)?.['@id']);
	if (typeof raw !== 'string') return undefined;
	try {
		return postingIdentity(new URL(raw, base).href);
	} catch {
		return undefined;
	}
}

/** Conflict recovery is intentionally narrow: one main, one H1, one matching posting. */
function singleVisiblePosting(
	html: string,
	postings: StructuredPosting[],
	expectedPosting?: StructuredPosting
): string | undefined {
	const mains = [...html.matchAll(/<main\b[^>]*>([\s\S]*?)<\/main>/gi)];
	if (mains.length !== 1) return undefined;
	const main = mains[0]![1]!;
	const headings = [...main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
	if (headings.length !== 1) return undefined;
	const title = singleLine(headings[0]![1]).toLowerCase();
	const match = postings.filter((posting) => posting.title.toLowerCase() === title);
	if (match.length !== 1 || !title || (expectedPosting && match[0] !== expectedPosting))
		return undefined;
	const text = stripHtml(main);
	const normalizedText = text.replace(/\s+/g, ' ').toLowerCase();
	if (
		postings.some(
			(posting) =>
				posting !== match[0] &&
				posting.title &&
				normalizedText.includes(posting.title.toLowerCase())
		)
	)
		return undefined;
	return hasJobDescriptionEvidence(text) ? text : undefined;
}

function structuredJobDescription(html: string, url?: string): StructuredJobRead {
	const postings: StructuredPosting[] = [];
	const pending = Array.from(jsonLdFromHtml(html));
	while (pending.length) {
		const node = pending.pop();
		if (Array.isArray(node)) {
			for (const item of node) pending.push(item);
			continue;
		}
		const entry = asRecord(node);
		if (!entry) continue;
		if (Array.isArray(entry['@graph'])) pending.push(entry['@graph']);
		const types: unknown[] = Array.isArray(entry['@type']) ? entry['@type'] : [entry['@type']];
		if (
			!types.some(
				(type) =>
					typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?JobPosting$/i.test(type)
			)
		)
			continue;
		const next: StructuredPosting = {
			title: singleLine(entry.title),
			company: singleLine(asRecord(entry.hiringOrganization)?.name),
			description: typeof entry.description === 'string' ? stripHtml(entry.description) : '',
			identity: metadataIdentity(entry, url)
		};
		if (
			!postings.some(
				(posting) =>
					posting.title === next.title &&
					posting.company === next.company &&
					posting.description === next.description &&
					posting.identity === next.identity
			)
		)
			postings.push(next);
	}
	if (!postings.length) return { kind: 'none' };
	const expected = url ? postingIdentity(url) : undefined;
	const identified = expected ? postings.filter(({ identity }) => identity === expected) : [];
	if (
		expected &&
		!identified.length &&
		postings.some(({ identity }) => identity && identity !== expected)
	) {
		return { kind: 'posting_mismatch' };
	}
	const candidates = identified.length ? identified : postings;
	if (candidates.length !== 1) {
		const visible = singleVisiblePosting(html, candidates);
		return visible ? { kind: 'found', text: visible } : { kind: 'ambiguous_posting' };
	}
	const posting = candidates[0]!;
	if (!hasJobDescriptionEvidence(posting.description)) {
		if (postings.length > 1) {
			const visible = singleVisiblePosting(html, postings, identified.length ? posting : undefined);
			return visible ? { kind: 'found', text: visible } : { kind: 'ambiguous_posting' };
		}
		return { kind: 'none' };
	}
	const metadata = [
		posting.title && `Job title: ${posting.title}`,
		posting.company && `Company: ${posting.company}`
	]
		.filter(Boolean)
		.join('\n');
	return { kind: 'found', text: [metadata, posting.description].filter(Boolean).join('\n\n') };
}

/** Readable sentences embedded in a client bundle, when the HTML body is only a shell. */
export function proseFromModule(source: string): string {
	const found: string[] = [];
	const re = /(['"`])((?:\\.|(?!\1).){24,320}?)\1/g;
	let match: RegExpExecArray | null;
	while ((match = re.exec(source)) && found.length < 24) {
		const text = match[2]!
			.replace(/\\n/g, ' ')
			.replace(/\\"/g, '"')
			.replace(/\\'/g, "'")
			.replace(/\s+/g, ' ')
			.trim();
		if (!/[a-zà-ÿ]/i.test(text) || !text.includes(' ')) continue;
		if (/[{}<>]|=>|function\b|https?:|webpack|\/assets\//i.test(text)) continue;
		if (found.includes(text)) continue;
		found.push(text);
	}
	return found.join('\n');
}

export function readableFromHtml(
	html: string,
	purpose: 'general' | 'job' = 'general',
	jobUrl?: string
): { text: string; embedded?: EmbeddedOrg; jobFailure?: PostingFailureCode } {
	if (purpose === 'job') {
		const structured = structuredJobDescription(html, jobUrl);
		if (structured.kind === 'found') return { text: structured.text };
		if (structured.kind !== 'none') return { text: '', jobFailure: structured.kind };
	}
	const embedded = purpose === 'general' ? embeddedOrgFromHtml(html) : undefined;
	const visible = stripHtml(html);
	const inline = proseFromModule(
		[...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi)]
			.filter(
				(match) =>
					purpose === 'general' ||
					!/\btype\s*=\s*['"]?application\/(?:ld\+)?json\b/i.test(match[1] ?? '')
			)
			.map((match) => match[2] ?? '')
			.join('\n')
	);
	// Organization metadata can help company research, but does not describe a vacancy.
	const context =
		purpose === 'general' ? [embedded?.description, embedded?.name, embedded?.locality] : [];
	const parts = [visible, ...context, inline].filter((part): part is string =>
		Boolean(part?.trim())
	);
	return { text: parts.join('\n\n').trim(), embedded };
}

function localScriptSrcs(html: string, base: string): string[] {
	const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((match) => match[1]!);
	const out: string[] = [];
	let origin: string;
	try {
		origin = new URL(base).origin;
	} catch {
		return [];
	}
	for (const src of srcs) {
		try {
			const url = new URL(src, base);
			if (url.origin !== origin || !/\.m?js(?:$|\?)/i.test(url.pathname)) continue;
			if (!out.includes(url.toString())) out.push(url.toString());
		} catch {
			/* ignore */
		}
		if (out.length >= 2) break;
	}
	return out;
}

export type PageFetchFailure = {
	ok: false;
	code:
		| 'invalid_url'
		| 'blocked_url'
		| 'public_proxy_unavailable'
		| 'fetch_failed'
		| 'empty_text'
		| 'unreachable'
		| 'timeout'
		| 'response_too_large'
		| PostingFailureCode;
	message: string;
};

function rejectedPosting(code: PostingFailureCode): PageFetchFailure {
	return {
		ok: false,
		code,
		message:
			code === 'posting_mismatch'
				? 'The returned vacancy did not match the requested job. Paste its description instead.'
				: 'The page contains conflicting vacancies. Open the individual job or paste its description.'
	};
}

function responseTooLarge(): PageFetchFailure {
	return {
		ok: false,
		code: 'response_too_large',
		message: 'The page was too large to import. Paste the relevant text instead.'
	};
}

export async function fetchPageText(
	url: string,
	timeoutMs = 12_000,
	purpose: 'general' | 'job' = 'general',
	sameOrigin?: string
): Promise<
	| {
			ok: true;
			text: string;
			finalUrl: string;
			embedded?: EmbeddedOrg;
			detailFields?: VerifiedJobDetailFields;
			aboutLinks?: string[];
	  }
	| PageFetchFailure
> {
	try {
		const parsed = new URL(url);
		if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
			throw new Error('invalid URL');
	} catch {
		return {
			ok: false,
			code: 'invalid_url',
			message: 'Provide an http(s) URL without credentials.'
		};
	}

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		validatePublicUrl(url);
		if (purpose === 'job') {
			const detail = await readPublicJobDetail(url, controller.signal);
			if (detail) return detail;
		}
		const response = await publicFetch(url, {
			signal: controller.signal,
			maxBytes: MAX_PAGE_BYTES,
			accept: 'text/html,application/xhtml+xml,text/plain',
			sameOrigin
		});

		if (!response.ok) {
			return {
				ok: false,
				code: 'fetch_failed',
				message: `Could not fetch URL (${response.status}). Paste the job description instead.`
			};
		}

		const finalUrl = response.url || url;
		if (purpose === 'job' && postingRedirectMismatch(url, finalUrl)) {
			await response.body?.cancel().catch(() => undefined);
			return rejectedPosting('posting_mismatch');
		}
		const html = await boundedResponseText(response, MAX_PAGE_BYTES, controller.signal);
		const readable = readableFromHtml(html, purpose, finalUrl);
		if (readable.jobFailure) return rejectedPosting(readable.jobFailure);
		let text = readable.text;
		let oversizedScript = false;
		let blockedScript = false;
		if (text.length < 80 && !(purpose === 'job' && hasJobDescriptionEvidence(text))) {
			for (const src of localScriptSrcs(html, finalUrl)) {
				try {
					const script = await publicFetch(src, {
						signal: controller.signal,
						maxBytes: MAX_SCRIPT_BYTES,
						accept: 'text/javascript,*/*',
						sameOrigin: new URL(finalUrl).origin
					});
					if (!script.ok) continue;
					const prose = proseFromModule(
						await boundedResponseText(script, MAX_SCRIPT_BYTES, controller.signal)
					);
					if (prose) text = `${text}\n${prose}`.trim();
				} catch (error) {
					if (error instanceof ResponseTooLargeError) oversizedScript = true;
					if (error instanceof UnsafePublicUrlError) blockedScript = true;
					// Other bundle failures can still leave useful HTML or JSON-LD.
					if (controller.signal.aborted) break;
				}
				if (text.length >= 80 || (purpose === 'job' && hasJobDescriptionEvidence(text))) break;
			}
		}
		const embedded = readable.embedded;
		const useful =
			purpose === 'job'
				? text.length > 0
				: text.length >= 80 ||
					Boolean(embedded?.name || embedded?.description || embedded?.locality);
		if (oversizedScript && (!useful || (purpose === 'job' && !hasJobDescriptionEvidence(text)))) {
			controller.signal.throwIfAborted();
			return responseTooLarge();
		}
		if (blockedScript && (!useful || (purpose === 'job' && !hasJobDescriptionEvidence(text)))) {
			controller.signal.throwIfAborted();
			throw new UnsafePublicUrlError();
		}
		if (!useful) {
			controller.signal.throwIfAborted();
			return {
				ok: false,
				code: 'empty_text',
				message: 'Little readable text from that URL. Paste the job description as fallback.'
			};
		}

		return {
			ok: true,
			text,
			finalUrl,
			embedded,
			aboutLinks: purpose === 'general' ? discoverAboutLinks(html, finalUrl) : undefined
		};
	} catch (error) {
		if (controller.signal.aborted) {
			return { ok: false, code: 'timeout', message: 'The page took too long to load.' };
		}
		if (error instanceof ResponseTooLargeError) return responseTooLarge();
		if (error instanceof UnsafePublicUrlError)
			return {
				ok: false,
				code: 'blocked_url',
				message: 'Intro can only read permitted public web pages. Paste the relevant text instead.'
			};
		if (error instanceof PublicProxyUnavailableError)
			return {
				ok: false,
				code: 'public_proxy_unavailable',
				message:
					'This network requires a proxy that Intro cannot verify for arbitrary URLs. Paste the relevant text instead.'
			};
		return {
			ok: false,
			code: 'unreachable',
			message: 'Could not reach that URL. Paste the job description instead.'
		};
	} finally {
		clearTimeout(timer);
	}
}

const SOCIAL_HOST = /(^|\.)(?:linkedin|facebook|instagram|twitter|x|tiktok|youtube)\.com$/i;

/** A LinkedIn company URL is not an about page. Deliberate LinkedIn fetch stays out of scope. */
export function isSocialProfileUrl(url: string): boolean {
	try {
		return SOCIAL_HOST.test(new URL(url).hostname);
	} catch {
		return /linkedin\.com/i.test(url);
	}
}

/** Discover likely about/careers links from homepage HTML (simple heuristic). */
export function discoverAboutLinks(html: string, baseUrl: string): string[] {
	const hrefs = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]);
	const abouty = hrefs.filter((h) => /about|company|who-we-are|careers|jobs|mission/i.test(h));
	const resolved: string[] = [];
	for (const href of abouty) {
		try {
			const target = validatePublicUrl(new URL(href, baseUrl).href);
			const u = target.href;
			if (target.origin !== new URL(baseUrl).origin || isSocialProfileUrl(u)) continue;
			if (!resolved.includes(u)) resolved.push(u);
		} catch {
			/* ignore */
		}
		if (resolved.length >= 4) break;
	}
	return resolved;
}
