import type { RequestHandler } from './$types';
import { extractJobFromText, factsFromJob } from '$lib/job/extract';
import { fetchPageText } from '$lib/job/fetch-page';

export const POST: RequestHandler = async ({ request }) => {
	let body: { url?: string; text?: string };
	try {
		body = (await request.json()) as { url?: string; text?: string };
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const url = body.url?.trim();
	const pasted = body.text?.trim();

	// Priority: URL first; paste is fallback (may also accompany a failed URL)
	if (url) {
		const fetched = await fetchPageText(url);
		if (fetched.ok) {
			const job = extractJobFromText(fetched.text, { source: 'url', url: fetched.finalUrl });
			const facts = factsFromJob(job);
			return Response.json({ ok: true, job, facts, via: 'url' });
		}

		if (pasted && pasted.length >= 40) {
			const job = extractJobFromText(pasted, { source: 'paste', url });
			const facts = factsFromJob(job);
			return Response.json({
				ok: true,
				job,
				facts,
				via: 'paste_fallback',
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

	const job = extractJobFromText(pasted, { source: 'paste' });
	const facts = factsFromJob(job);
	return Response.json({ ok: true, job, facts, via: 'paste' });
};
