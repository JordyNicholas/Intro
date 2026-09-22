import type { RequestHandler } from './$types';
import { structureProfileFromText } from '$lib/profile/structure';

/**
 * Best-effort URL fetch. LinkedIn and many boards block bots —
 * we always return a clear fallback message when fetch fails.
 */
export const POST: RequestHandler = async ({ request }) => {
	let body: { url?: string };
	try {
		body = (await request.json()) as { url?: string };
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
				'user-agent': 'IntroProfileIngest/0.1 (+https://github.com/JordyNicholas/Intro)',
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

		const profile = structureProfileFromText(text, {
			source: { kind: 'url', label: url }
		});

		return Response.json({ ok: true, profile, warning: 'url_best_effort' });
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
