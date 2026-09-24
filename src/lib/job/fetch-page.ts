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

export async function fetchPageText(
	url: string,
	timeoutMs = 12_000
): Promise<
	{ ok: true; text: string; finalUrl: string } | { ok: false; code: string; message: string }
> {
	if (!/^https?:\/\//i.test(url)) {
		return { ok: false, code: 'invalid_url', message: 'Provide an http(s) URL.' };
	}

	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), timeoutMs);
		const response = await fetch(url, {
			signal: controller.signal,
			redirect: 'follow',
			headers: {
				'user-agent': 'IntroJobIngest/0.1',
				accept: 'text/html,application/xhtml+xml,text/plain'
			}
		});
		clearTimeout(timer);

		if (!response.ok) {
			return {
				ok: false,
				code: 'fetch_failed',
				message: `Could not fetch URL (${response.status}). Paste the job description instead.`
			};
		}

		const html = await response.text();
		const text = stripHtml(html);
		if (text.length < 80) {
			return {
				ok: false,
				code: 'empty_text',
				message: 'Little readable text from that URL. Paste the job description as fallback.'
			};
		}

		return { ok: true, text, finalUrl: response.url || url };
	} catch {
		return {
			ok: false,
			code: 'unreachable',
			message: 'Could not reach that URL. Paste the job description instead.'
		};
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
			const u = new URL(href, baseUrl).toString();
			if (isSocialProfileUrl(u)) continue;
			if (!resolved.includes(u)) resolved.push(u);
		} catch {
			/* ignore */
		}
		if (resolved.length >= 4) break;
	}
	return resolved;
}
