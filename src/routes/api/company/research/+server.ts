import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import {
	factsFromCompanySiteText,
	factsFromEmbeddedOrg,
	factsFromUserNotes
} from '$lib/job/extract';
import { extractCompanyWithLlm } from '$lib/job/extract-company-with-llm';
import { discoverAboutLinks, fetchPageText, isSocialProfileUrl } from '$lib/job/fetch-page';
import type { CompanyFact } from '$lib/domain/application';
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
	const facts: CompanyFact[] = [];
	const warnings: string[] = [];
	let pageCorpus = '';

	function pushFacts(incoming: CompanyFact[]) {
		const seen = new Set(facts.map((fact) => fact.claim.trim().toLowerCase()));
		for (const fact of incoming) {
			const key = fact.claim.trim().toLowerCase();
			if (!key || seen.has(key)) continue;
			seen.add(key);
			facts.push(fact);
		}
	}

	if (website && isSocialProfileUrl(website)) {
		warnings.push('A LinkedIn company URL is not used as an about page.');
	} else if (website) {
		const home = await fetchPageText(website);
		if (home.ok) {
			pageCorpus += `\n${home.text}`;
			pushFacts(factsFromCompanySiteText(home.text, home.finalUrl, 'company_site'));
			if (home.embedded) pushFacts(factsFromEmbeddedOrg(home.embedded, home.finalUrl));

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
							pushFacts(factsFromCompanySiteText(page.text, page.finalUrl, 'about_page'));
							if (page.embedded) {
								pushFacts(factsFromEmbeddedOrg(page.embedded, page.finalUrl, 'about_page'));
							}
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
		pushFacts(factsFromUserNotes(notes));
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
