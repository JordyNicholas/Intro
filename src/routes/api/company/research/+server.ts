import type { RequestHandler } from './$types';
import { factsFromCompanySiteText, factsFromUserNotes } from '$lib/job/extract';
import { discoverAboutLinks, fetchPageText } from '$lib/job/fetch-page';

/**
 * Company facts ladder:
 * 1. caller already has job_post facts
 * 2. company website (this endpoint)
 * 3. about/careers subpages
 * 4. user notes
 */
export const POST: RequestHandler = async ({ request }) => {
	let body: { website?: string; notes?: string };
	try {
		body = (await request.json()) as { website?: string; notes?: string };
	} catch {
		return Response.json(
			{ ok: false, code: 'invalid_json', message: 'Body must be JSON.' },
			{ status: 400 }
		);
	}

	const website = body.website?.trim();
	const notes = body.notes?.trim();
	const facts = [];
	const warnings: string[] = [];

	if (website) {
		const home = await fetchPageText(website);
		if (home.ok) {
			facts.push(...factsFromCompanySiteText(home.text, home.finalUrl, 'company_site'));

			// Try a couple of about/careers pages from the raw HTML refetch is heavy —
			// re-fetch homepage HTML via a second call for link discovery.
			try {
				const htmlRes = await fetch(home.finalUrl, {
					headers: { 'user-agent': 'IntroJobIngest/0.1' }
				});
				if (htmlRes.ok) {
					const html = await htmlRes.text();
					const links = discoverAboutLinks(html, home.finalUrl);
					for (const link of links.slice(0, 2)) {
						const page = await fetchPageText(link);
						if (page.ok) {
							facts.push(...factsFromCompanySiteText(page.text, page.finalUrl, 'about_page'));
						}
					}
				}
			} catch {
				warnings.push('Could not scan about/careers links.');
			}
		} else {
			warnings.push(home.message);
		}
	}

	if (notes) {
		facts.push(...factsFromUserNotes(notes));
	}

	if (!website && !notes) {
		return Response.json(
			{
				ok: false,
				code: 'missing_input',
				message: 'Provide a company website and/or notes, or skip research.'
			},
			{ status: 400 }
		);
	}

	if (!facts.length) {
		return Response.json(
			{
				ok: false,
				code: 'no_facts',
				message:
					warnings[0] ??
					'No company facts extracted. Add notes or skip and tailor from the job post only.',
				warnings
			},
			{ status: 422 }
		);
	}

	return Response.json({ ok: true, facts, warnings });
};
