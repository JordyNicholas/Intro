import { safeParse } from 'valibot';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { cryptoRandomId } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';
import { factsFromJob } from './extract';
import { JobExtractReplySchema } from './extract-job-contract';

function grounded(text: string | undefined, corpus: string): string | undefined {
	const t = text?.trim();
	if (!t) return undefined;
	const hay = corpus.toLowerCase();
	if (hay.includes(t.toLowerCase())) return t;
	const tokens = t
		.toLowerCase()
		.split(/[^a-z0-9+#.]+/i)
		.filter((w) => w.length >= 4);
	if (tokens.length === 0) return undefined;
	if (tokens.every((w) => hay.includes(w))) return t;
	return undefined;
}

/**
 * Optional LLM refine of a deterministic JobTarget. Grounded against raw job text.
 */
export async function extractJobWithLlm(
	heuristic: JobTarget,
	options: {
		provider: LlmProvider;
		source: 'url' | 'paste';
		url?: string;
	}
): Promise<{ job: JobTarget; facts: CompanyFact[]; via: 'llm' | 'deterministic' }> {
	const corpus = heuristic.rawText;
	const fallback = () => ({
		job: heuristic,
		facts: factsFromJob(heuristic),
		via: 'deterministic' as const
	});
	try {
		const built = buildPrompt('extract_job', {
			source: options.source,
			url: options.url ?? heuristic.url,
			rawText: corpus
		});
		const response = await options.provider.completeJson<unknown>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 45_000
		});
		const parsed = safeParse(JobExtractReplySchema, response, { abortEarly: true });
		if (!parsed.success) return fallback();
		const raw = parsed.output;

		const keywords = raw.keywords
			.map((keyword) => grounded(keyword, corpus))
			.filter((keyword): keyword is string => Boolean(keyword));

		const job: JobTarget = {
			...heuristic,
			companyName: grounded(raw.companyName, corpus) ?? heuristic.companyName,
			jobTitle: grounded(raw.jobTitle, corpus) ?? heuristic.jobTitle,
			location: grounded(raw.location, corpus) ?? heuristic.location,
			keywords: keywords.length ? keywords : heuristic.keywords
		};

		const llmFacts: CompanyFact[] = raw.proposedFacts.flatMap(({ claim: proposed }) => {
			const claim = grounded(proposed, corpus);
			if (!claim) return [];
			return [
				{
					id: cryptoRandomId(),
					claim,
					sourceType: 'job_post',
					sourceUrl: job.url,
					status: 'proposed',
					via: 'llm'
				}
			];
		});

		const facts = llmFacts.length ? llmFacts : factsFromJob(job);
		return { job, facts, via: 'llm' };
	} catch {
		return fallback();
	}
}
