import {
	detectMappedProfileLanguage,
	mappedProfileLanguageBlock,
	profileLanguageBlock
} from '$lib/profile/import-language';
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

	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 12_000);
		const response = await fetch(url, {
			signal: controller.signal,
			headers: {
				'user-agent': 'IntroProfileIngest/0.1',
				accept: 'text/html,application/xhtml+xml,text/plain'
			},
			redirect: 'follow'
		});
		clearTimeout(timer);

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

		const html = await response.text();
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
	} catch {
		return Response.json(
			{
				ok: false,
				code: 'unreachable',
				message: 'Could not reach that URL. Prefer a PDF export, then paste.',
				fallback: 'paste_or_pdf'
			},
			{ status: 422 }
		);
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
