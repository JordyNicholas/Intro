import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { allowlistFromProfileJobFacts, textLooksGrounded } from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import {
	assembleCvHtmlFromTailored,
	buildCvDraftForPrompt,
	buildCvHtml,
	type BuildCvInput
} from './build';

export type TailorCvInput = BuildCvInput & {
	approvedFacts?: CompanyFact[];
};

/**
 * Prefer LLM-tailored CV when a provider is ready; fall back to deterministic HTML.
 */
export async function tailorCv(
	input: TailorCvInput,
	provider: LlmProvider | null
): Promise<{ html: string; via: 'deterministic' | 'llm'; templateId: string; lang: 'en' | 'pt' }> {
	const template = input.template;
	const deterministic = buildCvHtml(input);
	const draft = buildCvDraftForPrompt(input);
	const lang = draft.lang;

	if (!provider) {
		return { html: deterministic, via: 'deterministic', templateId: template.id, lang };
	}

	const job: JobTarget = input.job ?? {
		source: 'paste',
		rawText: '',
		keywords: []
	};
	const allowlist = allowlistFromProfileJobFacts({
		profile: input.profile,
		job,
		approvedFacts: input.approvedFacts ?? []
	});

	try {
		const { messages, schema } = buildPrompt('tailor_cv', {
			lang,
			templateId: template.id,
			templateName: template.name,
			sectionOrder: draft.sectionOrder,
			jobTitle: job.jobTitle,
			companyName: job.companyName,
			allowlist,
			draftSections: draft.sections,
			headerLines: draft.headerLines
		});

		const result = await provider.completeJson<{
			headerLines?: string[];
			sections?: { id?: string; body?: string }[];
		}>({
			messages,
			schema,
			timeoutMs: 60_000
		});

		const headerLines = (result.headerLines ?? [])
			.map((l) => l.trim())
			.filter(Boolean)
			.slice(0, 6);
		const sections = (result.sections ?? [])
			.map((s) => ({
				id: String(s.id ?? '').trim(),
				body: String(s.body ?? '').trim()
			}))
			.filter((s) => s.id && s.body.length > 8)
			.slice(0, 12);

		if (headerLines.length < 1 || sections.length < 1) {
			return { html: deterministic, via: 'deterministic', templateId: template.id, lang };
		}

		const groundedHeader = headerLines.every((l) => textLooksGrounded(l, allowlist));
		const groundedSections = sections.filter((s) => textLooksGrounded(s.body, allowlist));
		if (!groundedHeader || groundedSections.length < 1) {
			return { html: deterministic, via: 'deterministic', templateId: template.id, lang };
		}

		const html = assembleCvHtmlFromTailored({
			template,
			lang,
			headerLines,
			sections: groundedSections
		});

		return { html, via: 'llm', templateId: template.id, lang };
	} catch {
		return { html: deterministic, via: 'deterministic', templateId: template.id, lang };
	}
}
