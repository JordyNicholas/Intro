import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { extractJobFromText, factsFromJob } from '$lib/job/extract';
import { extractJobWithLlm } from '$lib/job/extract-with-llm';
import { fetchPageText } from '$lib/job/fetch-page';
import { titleFromJobUrl } from '$lib/job/job-url';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		url?: string;
		text?: string;
		assist?: boolean;
		connection?: AiConnection | null;
	};
	try {
		body = (await request.json()) as typeof body;
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const url = body.url?.trim();
	const pasted = body.text?.trim();
	const provider = body.assist ? providerFromConnection(body.connection) : null;

	async function maybeAssist(
		job: ReturnType<typeof extractJobFromText>,
		source: 'url' | 'paste',
		jobUrl?: string
	) {
		if (!provider) {
			return { job, facts: factsFromJob(job), via: 'deterministic' as const };
		}
		return extractJobWithLlm(job, { provider, source, url: jobUrl });
	}

	// Priority: URL first; paste is fallback (may also accompany a failed URL)
	if (url) {
		const fetched = await fetchPageText(url);
		if (fetched.ok) {
			const heuristic = extractJobFromText(fetched.text, {
				source: 'url',
				url: fetched.finalUrl
			});
			const { job, facts, via } = await maybeAssist(heuristic, 'url', fetched.finalUrl);
			return Response.json({ ok: true, job, facts, via: via === 'llm' ? 'url+llm' : 'url' });
		}

		if (pasted && pasted.length >= 40) {
			const heuristic = extractJobFromText(pasted, { source: 'paste', url });
			const { job, facts, via } = await maybeAssist(heuristic, 'paste', url);
			return Response.json({
				ok: true,
				job,
				facts,
				via: via === 'llm' ? 'paste_fallback+llm' : 'paste_fallback',
				warning: fetched.message
			});
		}

		// JavaScript shells (InHire and similar) still name the role in the URL slug.
		if (titleFromJobUrl(url)) {
			const heuristic = extractJobFromText('', { source: 'url', url });
			const { job, facts, via } = await maybeAssist(heuristic, 'url', url);
			return Response.json({
				ok: true,
				job,
				facts,
				via: via === 'llm' ? 'url_slug+llm' : 'url_slug',
				warning: fetched.message
			});
		}

		return Response.json(
			{
				ok: false,
				code: fetched.code,
				message: fetched.message,
				fallback: 'paste'
			},
			{ status: 422 }
		);
	}

	if (!pasted || pasted.length < 40) {
		return Response.json(
			{
				ok: false,
				code: 'too_short',
				message: 'Paste the job description (or provide a job URL).'
			},
			{ status: 422 }
		);
	}

	const heuristic = extractJobFromText(pasted, { source: 'paste' });
	const { job, facts, via } = await maybeAssist(heuristic, 'paste');
	return Response.json({
		ok: true,
		job,
		facts,
		via: via === 'llm' ? 'paste+llm' : 'paste'
	});
};
