import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact } from '$lib/domain/application';
import { cryptoRandomId } from '$lib/domain/profile';
import { buildPrompt } from '$lib/ai/prompts';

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

const SOURCE_TYPES = new Set(['job_post', 'company_site', 'about_page', 'user_notes', 'linkedin']);

/**
 * Optional LLM refine of company facts. Grounded against site/notes corpus.
 */
export async function extractCompanyWithLlm(
	heuristic: CompanyFact[],
	options: {
		provider: LlmProvider;
		website?: string;
		notes?: string;
		pageText?: string;
		jobCompanyName?: string;
	}
): Promise<{ facts: CompanyFact[]; via: 'llm' | 'deterministic' }> {
	const corpus = [options.pageText, options.notes, options.jobCompanyName]
		.filter(Boolean)
		.join('\n');
	if (!corpus.trim()) {
		return { facts: heuristic, via: 'deterministic' };
	}

	try {
		const built = buildPrompt('extract_company', {
			website: options.website,
			notes: options.notes,
			pageText: options.pageText,
			jobCompanyName: options.jobCompanyName
		});
		const raw = await options.provider.completeJson<{
			proposedFacts?: { claim?: string; sourceType?: string }[];
		}>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 45_000
		});

		const llmFacts: CompanyFact[] = Array.isArray(raw.proposedFacts)
			? (raw.proposedFacts
					.map((f) => {
						const claim = grounded(f?.claim, corpus);
						if (!claim) return null;
						const sourceType =
							f?.sourceType && SOURCE_TYPES.has(f.sourceType)
								? (f.sourceType as CompanyFact['sourceType'])
								: options.notes && !options.pageText
									? 'user_notes'
									: 'company_site';
						return {
							id: cryptoRandomId(),
							claim,
							sourceType,
							sourceUrl: options.website,
							status: 'proposed' as const,
							via: 'llm' as const
						};
					})
					.filter(Boolean) as CompanyFact[])
			: [];

		if (!llmFacts.length) {
			return { facts: heuristic, via: 'deterministic' };
		}

		// Prefer LLM facts when grounded; keep heuristic extras not duplicated.
		const seen = new Set(llmFacts.map((f) => f.claim.toLowerCase()));
		const merged = [
			...llmFacts,
			...heuristic
				.map((f) => ({ ...f, via: f.via ?? ('deterministic' as const) }))
				.filter((f) => !seen.has(f.claim.toLowerCase()))
		];
		return { facts: merged, via: 'llm' };
	} catch {
		return { facts: heuristic, via: 'deterministic' };
	}
}
