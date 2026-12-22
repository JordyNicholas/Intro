import type { RequestHandler } from './$types';
import type { AiConnection } from '$lib/domain/ai-connection';
import { applyManualJobTitle, extractJobFromText, factsFromJob } from '$lib/job/extract';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { extractJobWithLlm } from '$lib/job/extract-with-llm';
import { fetchPageText, type PageFetchFailure } from '$lib/job/fetch-page';
import type { VerifiedJobDetailFields } from '$lib/job/public-job-detail';
import { hasJobDescriptionEvidence } from '$lib/job/description-evidence';
import { titleFromJobUrl } from '$lib/job/job-url';
import type { JobIngestOutcome } from '$lib/job/ingest-outcome';
import { providerFromConnection } from '$lib/profile/normalize-with-llm';

export const POST: RequestHandler = async ({ request }) => {
	let body: {
		url?: string;
		text?: string;
		jobTitle?: string;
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
	const manualTitle = body.jobTitle?.trim();

	function withManualTitle(job: JobTarget, facts: CompanyFact[]) {
		const next = applyManualJobTitle(job, { jobTitle: manualTitle, paste: pasted });
		if (next === job || next.jobTitle === job.jobTitle) return { job, facts };
		const role = factsFromJob(next).filter((fact) => /^Role:/i.test(fact.claim));
		const rest = facts.filter((fact) => !/^Role:/i.test(fact.claim));
		return { job: next, facts: [...role, ...rest] };
	}

	async function maybeAssist(
		job: ReturnType<typeof extractJobFromText>,
		source: 'url' | 'paste',
		jobUrl?: string
	) {
		const provider =
			body.assist && job.rawText.trim() ? providerFromConnection(body.connection) : null;
		if (!provider) {
			return { job, facts: factsFromJob(job), via: 'deterministic' as const };
		}
		return extractJobWithLlm(job, { provider, source, url: jobUrl });
	}

	function imported(
		source: JobIngestOutcome['source'],
		extracted: Awaited<ReturnType<typeof maybeAssist>>,
		failure?: PageFetchFailure,
		detail?: VerifiedJobDetailFields
	) {
		const { job, facts } = withManualTitle(extracted.job, extracted.facts);
		const outcome: JobIngestOutcome = {
			source,
			assistance: !body.assist
				? 'off'
				: !job.rawText.trim()
					? 'needs_description'
					: extracted.via === 'llm'
						? 'llm'
						: 'fallback',
			fetchFailure: failure?.code,
			locationConflict: detail?.locationConflict
		};
		const legacySource = source === 'url_title' ? 'url_slug' : source;
		return Response.json({
			ok: true,
			job,
			facts,
			outcome,
			via: extracted.via === 'llm' ? `${legacySource}+llm` : legacySource,
			warning: failure?.message
		});
	}

	// Priority: URL first; paste is fallback (may also accompany a failed URL)
	if (url) {
		const fetched = await fetchPageText(url, undefined, 'job');
		if (fetched.ok && hasJobDescriptionEvidence(fetched.text)) {
			function fromDetail(job: JobTarget, detail: VerifiedJobDetailFields): JobTarget {
				return {
					...job,
					jobTitle: detail.jobTitle,
					companyName: detail.companyName,
					location: detail.location
				};
			}
			const parsed = extractJobFromText(fetched.text, { source: 'url', url: fetched.finalUrl });
			const detail = fetched.detailFields;
			const heuristic = detail ? fromDetail(parsed, detail) : parsed;
			const assisted = await maybeAssist(heuristic, 'url', fetched.finalUrl);
			if (detail) {
				const job = fromDetail(assisted.job, detail);
				const isMetadata = (fact: CompanyFact) => /^(?:Role|Company|Location):/i.test(fact.claim);
				const metadata = factsFromJob(job).filter(isMetadata);
				return imported(
					'url',
					{
						...assisted,
						job,
						facts: [...metadata, ...assisted.facts.filter((fact) => !isMetadata(fact))]
					},
					undefined,
					detail
				);
			}
			return imported('url', assisted);
		}

		const failure: PageFetchFailure = fetched.ok
			? {
					ok: false,
					code: 'empty_text',
					message: 'The page did not provide a usable job description. Paste it instead.'
				}
			: fetched;

		const blocked = ['blocked_url', 'invalid_url', 'public_proxy_unavailable'].includes(
			failure.code
		);
		if (pasted && pasted.length >= 40) {
			// The pasted text is eligible evidence; an unverified destination isn't
			// passed into the provider prompt. Retain a non-credential source reference locally.
			const heuristic = extractJobFromText(pasted, {
				source: 'paste',
				url: blocked ? undefined : url
			});
			const assisted = await maybeAssist(heuristic, 'paste', blocked ? undefined : url);
			if (blocked && failure.code !== 'invalid_url') assisted.job = { ...assisted.job, url };
			return imported('paste_fallback', assisted, failure);
		}

		// JavaScript shells (InHire and similar) still name the role in the URL slug.
		if (!blocked && titleFromJobUrl(url)) {
			const heuristic = extractJobFromText('', { source: 'url', url });
			const assisted = await maybeAssist(heuristic, 'url', url);
			return imported('url_title', assisted, failure);
		}

		return Response.json(
			{
				ok: false,
				code: failure.code,
				message: failure.message,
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
	const assisted = await maybeAssist(heuristic, 'paste');
	return imported('paste', assisted);
};
