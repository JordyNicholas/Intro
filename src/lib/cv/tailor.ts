import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact, JobTarget } from '$lib/domain/application';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import {
	errorCodeFrom,
	type GenerationErrorCode,
	type GenerationTrace
} from '$lib/ai/generation-trace';
import {
	allowlistFromProfileJobFacts,
	keepDraftSectionsWhenUngrounded,
	textLooksGrounded,
	vocabAllowlistFromJobSpec
} from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import { briefCompany, briefingMatchesLang } from '$lib/job/brief-company';
import {
	assembleCvHtmlFromTailored,
	buildCvDraftForPrompt,
	buildCvHtml,
	type BuildCvInput
} from './build';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { buildJobSpec } from '$lib/job/job-spec';

export type TailorCvInput = BuildCvInput & {
	approvedFacts?: CompanyFact[];
	companyFacts?: CompanyFact[];
	companyBriefing?: CompanyBriefing | null;
	userNotes?: string;
};

export type TailorCvResult = {
	html: string;
	via: 'deterministic' | 'llm';
	templateId: string;
	lang: 'en' | 'pt';
	companyBriefing?: CompanyBriefing;
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
	trace?: GenerationTrace;
};

/**
 * Prefer LLM-tailored CV when a provider is ready; fall back to deterministic HTML.
 * Ensures a company briefing exists before tailor.
 */
export async function tailorCv(
	input: TailorCvInput,
	provider: LlmProvider | null
): Promise<TailorCvResult> {
	const template = input.template;
	const sanitized = { ...input, profile: sanitizeProfileForGenerate(input.profile) };
	const deterministic = buildCvHtml(sanitized);
	const draft = buildCvDraftForPrompt(sanitized);
	const lang = draft.lang;

	const job: JobTarget = input.job ?? {
		source: 'paste',
		rawText: '',
		keywords: []
	};

	const facts = input.companyFacts?.length
		? input.companyFacts
		: (input.approvedFacts ?? []).map((f) => ({ ...f, status: 'approved' as const }));

	const reusable = briefingMatchesLang(input.companyBriefing, lang) ? input.companyBriefing! : null;

	const companyBriefing =
		reusable ??
		(await briefCompany(
			{
				facts,
				job,
				profile: sanitized.profile,
				userNotes: input.userNotes,
				lang
			},
			provider
		));

	if (!provider) {
		return {
			html: deterministic,
			via: 'deterministic',
			templateId: template.id,
			lang,
			companyBriefing,
			fallbackReason: 'no_provider'
		};
	}

	const claims = allowlistFromProfileJobFacts({
		profile: sanitized.profile,
		job,
		approvedFacts: input.approvedFacts ?? []
	});
	if (companyBriefing.summary) claims.push(companyBriefing.summary);
	claims.push(...companyBriefing.themes);

	const startedAt = Date.now();
	let promptVersion: string | undefined;
	let promptHash: string | undefined;
	try {
		const instruction = resolveInstruction('cv', template.id);
		const jobSpec = buildJobSpec(job);
		const vocab = vocabAllowlistFromJobSpec(jobSpec);
		const built = buildPrompt('tailor_cv', {
			lang,
			templateId: template.id,
			templateName: template.name,
			sectionOrder: draft.sectionOrder,
			templateGuidance: guidanceFromInstruction('cv', template.id, template.guidance),
			templateInstruction: instruction?.body,
			candidateName: input.profile.identity.fullName,
			candidateHeadline: input.profile.identity.headline,
			jobTitle: job.jobTitle,
			companyName: job.companyName,
			jobKeywords: jobSpec.keywords,
			jobSpec,
			companyBriefing: {
				summary: companyBriefing.summary,
				themes: companyBriefing.themes,
				toneNotes: companyBriefing.toneNotes
			},
			allowlist: claims,
			draftSections: draft.sections,
			headerLines: draft.headerLines
		});
		promptVersion = built.version;
		promptHash = built.hash;

		const result = await provider.completeJson<{
			headerLines?: string[];
			sections?: { id?: string; body?: string }[];
		}>({
			messages: built.messages,
			schema: built.schema,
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

		const latencyMs = Math.max(0, Date.now() - startedAt);
		const traceBase = {
			step: 'tailor_cv' as const,
			promptVersion: built.version,
			promptHash: built.hash,
			providerId: provider.id,
			latencyMs
		};

		if (headerLines.length < 1 || sections.length < 1) {
			return {
				html: deterministic,
				via: 'deterministic',
				templateId: template.id,
				lang,
				companyBriefing,
				fallbackReason: 'incomplete',
				trace: { ...traceBase, via: 'deterministic', fallbackReason: 'incomplete' }
			};
		}

		const headerGrounded = headerLines.every((l) => textLooksGrounded(l, claims, vocab));
		const safeHeader = headerGrounded ? headerLines : draft.headerLines;
		const merged = keepDraftSectionsWhenUngrounded(draft.sections, sections, claims, vocab);
		if (safeHeader.length < 1 || merged.length < 1) {
			return {
				html: deterministic,
				via: 'deterministic',
				templateId: template.id,
				lang,
				companyBriefing,
				fallbackReason: 'ungrounded',
				trace: { ...traceBase, via: 'deterministic', fallbackReason: 'ungrounded' }
			};
		}

		const usedLlm = headerGrounded || merged.some((section) => section.source === 'llm');
		if (!usedLlm) {
			return {
				html: deterministic,
				via: 'deterministic',
				templateId: template.id,
				lang,
				companyBriefing,
				fallbackReason: 'ungrounded',
				trace: { ...traceBase, via: 'deterministic', fallbackReason: 'ungrounded' }
			};
		}

		const html = assembleCvHtmlFromTailored({
			template,
			lang,
			headerLines: safeHeader,
			sections: merged
		});

		return {
			html,
			via: 'llm',
			templateId: template.id,
			lang,
			companyBriefing,
			trace: { ...traceBase, via: 'llm' }
		};
	} catch (err) {
		const errorCode = errorCodeFrom(err);
		return {
			html: deterministic,
			via: 'deterministic',
			templateId: template.id,
			lang,
			companyBriefing,
			fallbackReason: 'error',
			errorCode,
			trace:
				promptVersion && promptHash
					? {
							step: 'tailor_cv',
							promptVersion,
							promptHash,
							providerId: provider.id,
							latencyMs: Math.max(0, Date.now() - startedAt),
							via: 'deterministic',
							fallbackReason: 'error',
							errorCode
						}
					: undefined
		};
	}
}
