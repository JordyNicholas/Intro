import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { factsFromCompanySiteText, factsFromUserNotes } from '$lib/job/extract';
import { extractCompanyWithLlm } from '$lib/job/extract-company-with-llm';
import { discoverAboutLinks, fetchPageText } from '$lib/job/fetch-page';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';

/**
 * Company facts ladder:
 * 1. caller already has job_post facts
 * 2. company website (this endpoint)
 * 3. about/careers subpages
 * 4. user notes
 * Optional assist: grounded extract_company after heuristic.
 */
export const POST: RequestHandler = async ({ request }) => {
	let body: {
		website?: string;
		notes?: string;
		assist?: boolean;
		connection?: AiConnection | null;
		jobCompanyName?: string;
	};
	try {
		body = (await request.json()) as typeof body;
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
	let pageCorpus = '';

	if (website) {
		const home = await fetchPageText(website);
		if (home.ok) {
			pageCorpus += `\n${home.text}`;
			facts.push(...factsFromCompanySiteText(home.text, home.finalUrl, 'company_site'));

			try {
				const htmlRes = await fetch(home.finalUrl, {
					headers: { 'user-agent': 'IntroJobIngest/0.1' }
				});
				if (htmlRes.ok) {
					const html = await htmlRes.text();
					// Cap + parallelize — about pages used to run serially at 12s each.
					const links = discoverAboutLinks(html, home.finalUrl).slice(0, 2);
					const pages = await Promise.all(links.map((link) => fetchPageText(link, 8_000)));
					for (const page of pages) {
						if (page.ok) {
							pageCorpus += `\n${page.text}`;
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

	const provider = body.assist ? providerFromConnection(body.connection) : null;
	if (provider) {
		const { facts: refined, via } = await extractCompanyWithLlm(facts, {
			provider,
			website,
			notes,
			pageText: pageCorpus || undefined,
			jobCompanyName: body.jobCompanyName
		});
		if (!refined.length) {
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
		return Response.json({ ok: true, facts: refined, warnings, via });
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

	return Response.json({ ok: true, facts, warnings, via: 'deterministic' });
};
