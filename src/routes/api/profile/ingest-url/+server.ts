import {
	detectMappedProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from '$lib/profile/import-language';
import {
	publicFetch,
	UnsafePublicUrlError,
	PublicProxyUnavailableError
} from '$lib/job/public-http';
import { boundedResponseText, ResponseTooLargeError } from '$lib/job/bounded-response-text';
import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { structureProfileFromText } from '$lib/profile/structure';
import { normalizeProfileWithLlm, providerFromConnection } from '$lib/profile/normalize-with-llm';

/**
 * Best-effort URL fetch. LinkedIn and many boards block bots —
 * we always return a clear fallback message when fetch fails.
 */
export const POST: RequestHandler = async ({ request }) => {
	let body: {
		url?: string;
		assist?: boolean;
		connection?: AiConnection | null;
		lang?: 'en' | 'pt';
		profileLang?: 'en' | 'pt';
	};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const url = body.url?.trim() ?? '';
	if (!/^https?:\/\//i.test(url)) {
		return Response.json(
			{ ok: false, code: 'invalid_url', message: 'Provide an http(s) URL.' },
			{ status: 400 }
		);
	}

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 12_000);
	try {
		const response = await publicFetch(url, {
			signal: controller.signal,
			maxBytes: 2 * 1024 * 1024,
			accept: 'text/html,application/xhtml+xml,text/plain'
		});

		if (!response.ok) {
			return Response.json(
				{
					ok: false,
					code: 'fetch_failed',
					message: `Could not fetch that URL (${response.status}). Upload a PDF export or paste the profile text.`,
					fallback: 'paste_or_pdf'
				},
				{ status: 422 }
			);
		}

		const html = await boundedResponseText(response, 2 * 1024 * 1024, controller.signal);
		clearTimeout(timer);
		const text = htmlToRoughText(html);
		if (text.length < 80) {
			return Response.json(
				{
					ok: false,
					code: 'empty_text',
					message:
						'The page returned little readable text (common for LinkedIn). Upload a PDF export or paste instead.',
					fallback: 'paste_or_pdf'
				},
				{ status: 422 }
			);
		}

		const blocked = profileLanguageBlock(text, body.profileLang);
		if (blocked) return blocked;

		const heuristic = structureProfileFromText(text, {
			source: { kind: 'url', label: url }
		});

		const mappedBlock = mappedProfileLanguageBlock(heuristic, body.profileLang);
		if (mappedBlock) return mappedBlock;

		const provider = body.assist ? providerFromConnection(body.connection) : null;
		if (provider) {
			const { profile, via } = await normalizeProfileWithLlm(heuristic, {
				sourceText: text,
				provider,
				lang: body.lang
			});
			const mappedLang = detectMappedProfileLanguage(profile);
			if (body.profileLang == null || mappedLang === 'unknown' || mappedLang === body.profileLang) {
				return Response.json({ ok: true, profile, warning: 'url_best_effort', via });
			}
		}

		return Response.json({
			ok: true,
			profile: heuristic,
			warning: 'url_best_effort',
			via: 'deterministic'
		});
	} catch (error) {
		const code = controller.signal.aborted
			? 'timeout'
			: error instanceof UnsafePublicUrlError
				? 'blocked_url'
				: error instanceof PublicProxyUnavailableError
					? 'public_proxy_unavailable'
					: error instanceof ResponseTooLargeError
						? 'response_too_large'
						: 'unreachable';
		const message =
			code === 'blocked_url'
				? 'Intro can only read permitted public web pages.'
				: code === 'public_proxy_unavailable'
					? 'This network requires a proxy that Intro cannot verify for arbitrary URLs.'
					: code === 'response_too_large'
						? 'The profile page is too large to import.'
						: code === 'timeout'
							? 'The profile page took too long to load.'
							: 'Could not reach that URL.';
		return Response.json(
			{
				ok: false,
				code,
				message: message + ' Upload a PDF export or paste instead.',
				fallback: 'paste_or_pdf'
			},
			{ status: 422 }
		);
	} finally {
		clearTimeout(timer);
	}
};

function htmlToRoughText(html: string): string {
	return html
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<[^>]+>/g, '\n')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}
