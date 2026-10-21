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
	vocabAllowlistFromJobSpec
} from '$lib/ai/allowlist';
import { completeWithSchemaRepair } from '$lib/ai/schema-repair';
import { buildPrompt } from '$lib/ai/prompts';
import { briefCompany, briefingMatchesLang } from '$lib/job/brief-company';
import {
	assembleCvHtmlFromTailored,
	buildCvDraftForPrompt,
	buildCvHtml,
	type BuildCvInput,
	type CvDraftSection
} from './build';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import {
	appendUnsupportedClaims,
	auditHeaderLines,
	auditTailorSections,
	parseTailorCvLlm,
	sectionsFromDraft,
	tailorCvStage,
	tailorStatus,
	unsupportedFromRevertedLlm,
	type GenerationStage,
	type GenerationStatus,
	type GenerationWarning,
	type TailorSection
} from './tailor-schema';

export type { GenerationStage, GenerationStatus, GenerationWarning, TailorSection };
export type { TailorClaim } from './tailor-schema';

export type TailorCvInput = BuildCvInput & {
	approvedFacts?: CompanyFact[];
	companyFacts?: CompanyFact[];
	companyBriefing?: CompanyBriefing | null;
	userNotes?: string;
	signal?: AbortSignal;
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
	sections: TailorSection[];
	status: GenerationStatus;
	stages: GenerationStage[];
};

function envelope(
	base: Omit<TailorCvResult, 'sections' | 'status' | 'stages'>,
	input: {
		sections: TailorSection[];
		source: 'llm' | 'fallback';
		state: GenerationStage['state'];
		warnings?: GenerationWarning[];
		errorCode?: GenerationErrorCode;
	}
): TailorCvResult {
	return {
		...base,
		sections: input.sections,
		status: tailorStatus({
			source: input.source,
			code: input.errorCode ?? base.errorCode ?? null,
			warnings: input.warnings
		}),
		stages: tailorCvStage(input.state, input.errorCode ?? base.errorCode)
	};
}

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
	const draftSections = sectionsFromDraft(draft.sections);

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

	const fallbackBase = {
		html: deterministic,
		via: 'deterministic' as const,
		templateId: template.id,
		lang,
		companyBriefing
	};

	if (!provider) {
		return envelope(
			{ ...fallbackBase, fallbackReason: 'no_provider' },
			{
				sections: draftSections,
				source: 'fallback',
				state: 'fallback'
			}
		);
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
		const jobSpec = resolvePromptJobSpec(job, input.jobSpec);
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

		const { value, repaired } = await completeWithSchemaRepair(
			provider,
			{
				messages: built.messages,
				schema: built.schema,
				timeoutMs: 60_000,
				signal: input.signal
			},
			parseTailorCvLlm
		);

		const headerLines = value.headerLines.slice(0, 6);
		const llmSections = value.sections
			.filter((s) => s.content.length > 8)
			.slice(0, 12)
			.map((s) => ({
				id: s.id,
				title: s.title,
				body: s.content,
				claims: s.claims
			}));

		const latencyMs = Math.max(0, Date.now() - startedAt);
		const traceBase = {
			step: 'tailor_cv' as const,
			promptVersion: built.version,
			promptHash: built.hash,
			providerId: provider.id,
			latencyMs
		};

		const warnings: GenerationWarning[] = [];
		if (repaired) {
			warnings.push({
				kind: 'schema_repaired',
				message: 'LLM output was repaired once to match the tailor_cv schema.'
			});
		}
		if (
			value.headerLines.length > 6 ||
			value.sections.filter((s) => s.content.length > 8).length > 12
		) {
			warnings.push({
				kind: 'truncated',
				message: 'Tailor output was truncated to the section and header limits.'
			});
		}

		if (headerLines.length < 1 || llmSections.length < 1) {
			return envelope(
				{
					...fallbackBase,
					fallbackReason: 'incomplete',
					trace: { ...traceBase, via: 'deterministic', fallbackReason: 'incomplete' }
				},
				{ sections: draftSections, source: 'fallback', state: 'fallback', warnings }
			);
		}

		const headerAudit = auditHeaderLines({
			headerLines,
			profile: sanitized.profile,
			jobSpec,
			repaired
		});
		const headerGrounded = headerAudit.supported;
		const safeHeader = headerGrounded ? headerLines : draft.headerLines;
		warnings.push(...headerAudit.warnings);
		const llmById = new Map(llmSections.map((s) => [s.id, s]));
		const draftById = new Map<string, CvDraftSection>(draft.sections.map((s) => [s.id, s]));
		const llmAudit = auditTailorSections({
			sections: llmSections.map((section) => ({
				id: section.id,
				title: (section.title || draftById.get(section.id)?.heading || section.id).trim(),
				content: section.body,
				claims: section.claims
			})),
			profile: sanitized.profile,
			jobSpec,
			repaired
		});
		const merged = keepDraftSectionsWhenUngrounded(
			draft.sections,
			llmSections.map((s) => ({ id: s.id, body: s.body })),
			claims,
			vocab
		);
		const revertedIds = new Set<string>();
		for (const section of merged) {
			if (section.source === 'draft') revertedIds.add(section.id);
		}
		for (const section of llmAudit.sections) {
			if (!merged.some((item) => item.id === section.id && item.source === 'llm')) {
				revertedIds.add(section.id);
			}
		}
		const revertedAudit = unsupportedFromRevertedLlm(llmAudit, revertedIds);

		if (safeHeader.length < 1 || merged.length < 1) {
			return envelope(
				{
					...fallbackBase,
					fallbackReason: 'ungrounded',
					trace: { ...traceBase, via: 'deterministic', fallbackReason: 'ungrounded' }
				},
				{
					sections: draftSections,
					source: 'fallback',
					state: 'fallback',
					warnings: [...warnings, ...revertedAudit.warnings]
				}
			);
		}

		const usedLlm = headerGrounded || merged.some((section) => section.source === 'llm');
		if (!usedLlm) {
			return envelope(
				{
					...fallbackBase,
					fallbackReason: 'ungrounded',
					trace: { ...traceBase, via: 'deterministic', fallbackReason: 'ungrounded' }
				},
				{
					sections: draftSections.map((section) =>
						appendUnsupportedClaims(section, revertedAudit.claimsBySection.get(section.id))
					),
					source: 'fallback',
					state: 'fallback',
					warnings: [...warnings, ...revertedAudit.warnings]
				}
			);
		}

		const html = assembleCvHtmlFromTailored({
			template,
			lang,
			headerLines: safeHeader,
			sections: merged
		});

		const structured = auditTailorSections({
			sections: merged.map((section) => {
				const llm = llmById.get(section.id);
				const prior = draftById.get(section.id);
				return {
					id: section.id,
					title: (llm?.title || prior?.heading || section.id).trim(),
					content: section.body,
					claims: section.source === 'llm' ? (llm?.claims ?? []) : []
				};
			}),
			profile: sanitized.profile,
			jobSpec,
			repaired
		});
		warnings.push(...structured.warnings, ...revertedAudit.warnings);
		structured.sections = structured.sections.map((section) =>
			appendUnsupportedClaims(section, revertedAudit.claimsBySection.get(section.id))
		);
		if (!headerGrounded) {
			structured.sections = [
				{
					...headerAudit.section,
					content: safeHeader.join('\n'),
					claims: headerAudit.section.claims.filter((claim) => !claim.supported)
				},
				...structured.sections
			];
		}

		return envelope(
			{
				html,
				via: 'llm',
				templateId: template.id,
				lang,
				companyBriefing,
				trace: { ...traceBase, via: 'llm' }
			},
			{
				sections: structured.sections,
				source: 'llm',
				state: 'ok',
				warnings
			}
		);
	} catch (err) {
		const errorCode = errorCodeFrom(err);
		return envelope(
			{
				...fallbackBase,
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
			},
			{
				sections: draftSections,
				source: 'fallback',
				state: 'error',
				errorCode
			}
		);
	}
}
