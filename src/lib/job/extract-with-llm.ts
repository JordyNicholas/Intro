import { safeParse } from 'valibot';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { cryptoRandomId } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';
import { factsFromJob } from './extract';
import {
	JOB_EXTRACT_FACT_CHARS,
	JOB_EXTRACT_INPUT_CHARS,
	JobExtractReplySchema
} from './extract-job-contract';
import { stripInjectionLines } from './job-spec';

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

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function compact(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

function quoteKey(text: string): string {
	// Accept a missing final period, but do not turn a question into a statement.
	return compact(text).replace(/\.$/, '').normalize('NFC').toLowerCase();
}

function sourceQuotes(posting: string): Map<string, string> {
	const quotes = new Map<string, string>();
	const truncated = posting.length > JOB_EXTRACT_INPUT_CHARS;
	const cleanLines = posting
		.slice(0, JOB_EXTRACT_INPUT_CHARS)
		.split(/\r?\n/)
		.map((line) => stripInjectionLines(line))
		.join('\n');
	// A blank line or new bullet starts a separate span; a wrapped line within a
	// paragraph does not. Never assemble fact phrases from different source spans.
	const blocks = cleanLines.split(/\n[^\S\n]*\n|\n(?=[^\S\n]*[•*-]\s)/);
	for (const [index, block] of blocks.entries()) {
		const content = compact(block.replace(/^\s*[•*-]\s+/, ''));
		for (const { segment, index: offset } of sentenceSegmenter.segment(content)) {
			if (truncated && index === blocks.length - 1 && offset + segment.length === content.length) {
				continue;
			}
			const quote = segment.trim();
			const key = quoteKey(quote);
			if (key && quote.length <= JOB_EXTRACT_FACT_CHARS && !quotes.has(key)) {
				quotes.set(key, quote);
			}
		}
	}
	return quotes;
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

		const quotes = raw.proposedFacts.length ? sourceQuotes(corpus) : new Map<string, string>();
		const llmFacts: CompanyFact[] = raw.proposedFacts.flatMap(({ claim: proposed }) => {
			const key = quoteKey(proposed);
			const claim = quotes.get(key);
			if (!claim) return [];
			quotes.delete(key);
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
