import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { cryptoRandomId } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';
import { factsFromJob } from './extract';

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
	try {
		const built = buildPrompt('extract_job', {
			source: options.source,
			url: options.url ?? heuristic.url,
			rawText: corpus
		});
		const raw = await options.provider.completeJson<{
			companyName?: string;
			jobTitle?: string;
			location?: string;
			keywords?: string[];
			proposedFacts?: { claim?: string; sourceType?: string }[];
		}>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 45_000
		});

		const keywords = Array.isArray(raw.keywords)
			? raw.keywords
					.filter((k): k is string => typeof k === 'string')
					.map((k) => grounded(k, corpus))
					.filter((k): k is string => Boolean(k))
			: [];

		const job: JobTarget = {
			...heuristic,
			companyName: grounded(raw.companyName, corpus) ?? heuristic.companyName,
			jobTitle: grounded(raw.jobTitle, corpus) ?? heuristic.jobTitle,
			location: grounded(raw.location, corpus) ?? heuristic.location,
			keywords: keywords.length ? keywords : heuristic.keywords
		};

		const llmFacts: CompanyFact[] = Array.isArray(raw.proposedFacts)
			? (raw.proposedFacts
					.map((f) => {
						const claim = grounded(f?.claim, corpus);
						if (!claim) return null;
						return {
							id: cryptoRandomId(),
							claim,
							sourceType: 'job_post' as const,
							sourceUrl: job.url,
							status: 'proposed' as const,
							via: 'llm' as const
						};
					})
					.filter(Boolean) as CompanyFact[])
			: [];

		const facts = llmFacts.length ? llmFacts : factsFromJob(job);
		return { job, facts, via: 'llm' };
	} catch {
		return { job: heuristic, facts: factsFromJob(heuristic), via: 'deterministic' };
	}
}
