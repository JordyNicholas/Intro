import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact, JobTarget } from '$lib/domain/application';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import {
	errorCodeFrom,
	type GenerationErrorCode,
	type GenerationTrace
} from '$lib/ai/generation-trace';
import {
	allowlistFromProfileFacts,
	allowlistFromProfileJobFacts,
	keepDraftSectionsWhenUngrounded
} from '$lib/ai/allowlist';
import { completeWithSchemaRepair } from '$lib/ai/schema-repair';
import type { DraftApprovalSnapshot } from '$lib/fit/draft-approval';
import {
	applyCvExperiencePlan,
	cvExperienceOptions,
	orderWithinFittedExperience
} from './experience-plan';
import { fitCvDraft } from './fit-length';
import { scopeCvSectionProposals } from './section-scope';
import { profileEntryLines } from '$lib/profile/entry-details';
import { skillsInText } from './keywords';
import { MAX_CV_PAGES } from './length';
import { layoutCvHtml } from '$lib/export/pdf';
import { composePrompt } from '$lib/ai/prompts/builder';
import { groundedTailorCvPrompt } from '$lib/ai/prompts/grounded-tailor-cv';
import { tailorCvPrompt } from '$lib/ai/prompts/tailor_cv';
import { briefCompany, type BriefingConnection } from '$lib/job/brief-company';
import {
	assembleCvHtmlFromTailored,
	buildCvDraftForPrompt,
	canonicalCvExperience,
	prepareCvProfile,
	type BuildCvInput,
	type CvDraftSection
} from './build';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import { coverMustHave } from '$lib/job/requirement-coverage';
import {
	appendUnsupportedClaims,
	auditHeaderLines,
	auditTailorSections,
	languageMismatchWarning,
	neutralizeDeliveredSections,
	parseTailorCvLlm,
	sectionsFromDraft,
	sectionsTextBlob,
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
	briefingConnection?: BriefingConnection | null;
	userNotes?: string;
	signal?: AbortSignal;
	/** Server-owned context; never parsed directly from a provider or HTTP request field. */
	experienceApproval?: {
		application: Parameters<typeof applyCvExperiencePlan>[0];
		snapshot: DraftApprovalSnapshot;
	};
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
		coverage: ReturnType<typeof coverMustHave>;
		lang: 'en' | 'pt';
	}
): TailorCvResult {
	const warnings = [...(input.warnings ?? [])];
	const langWarning = languageMismatchWarning(sectionsTextBlob(input.sections), input.lang);
	if (langWarning && !warnings.some((warning) => warning.kind === 'lang_mismatch')) {
		warnings.push(langWarning);
	}
	return {
		...base,
		sections: input.sections,
		status: tailorStatus({
			source: input.source,
			code: input.errorCode ?? base.errorCode ?? null,
			warnings,
			coverage: input.coverage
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
	const fitted = await fitCvDraft(sanitized);
	const deterministic = fitted.html;
	const draft = buildCvDraftForPrompt(fitted.input);
	const lang = draft.lang;
	const draftSections = sectionsFromDraft(draft.sections);

	const job: JobTarget = input.job ?? {
		source: 'paste',
		rawText: '',
		keywords: []
	};
	const jobSpec = resolvePromptJobSpec(job, input.jobSpec);
	const coverage = coverMustHave(jobSpec, sanitized.profile);

	const facts = input.companyFacts?.length
		? input.companyFacts
		: (input.approvedFacts ?? []).map((f) => ({ ...f, status: 'approved' as const }));

	const companyBriefing = await briefCompany(
		{
			facts,
			job,
			lang,
			signal: input.signal,
			cachedBriefing: input.companyBriefing,
			briefingConnection: input.briefingConnection
		},
		provider
	);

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
				state: 'fallback',
				coverage,
				lang
			}
		);
	}

	const approval = input.experienceApproval;
	const showExperience = draft.sections.some(({ id }) => id === 'experience');
	const fittedSourceProfile = approval ? prepareCvProfile(fitted.input) : undefined;
	const fittedExperienceProfile = showExperience ? fittedSourceProfile : undefined;
	const fittedBullets = new Map(
		fittedExperienceProfile?.experience.map(({ id, bullets }) => [id, new Set(bullets)])
	);
	const experienceChoices =
		approval && fittedExperienceProfile
			? cvExperienceOptions(approval.snapshot).filter(({ pick, text }) =>
					fittedBullets.get(pick.roleId)?.has(text)
				)
			: [];

	const claims = approval
		? allowlistFromProfileFacts({ profile: sanitized.profile, approvedFacts: [] })
		: allowlistFromProfileJobFacts({
				profile: sanitized.profile,
				job,
				approvedFacts: input.approvedFacts ?? []
			});
	if (!approval) {
		if (companyBriefing.summary) claims.push(companyBriefing.summary);
		claims.push(...companyBriefing.themes);
	}

	const startedAt = Date.now();
	let promptVersion: string | undefined;
	let promptHash: string | undefined;
	try {
		const instruction = approval ? null : resolveInstruction('cv', template.id);
		const built = composePrompt(
			approval
				? groundedTailorCvPrompt(
						template.kind === 'curated' ? template.id : undefined,
						draft.sections.filter(({ id }) => id !== 'experience').map(({ id }) => id)
					)
				: tailorCvPrompt,
			{
				lang,
				templateId: template.id,
				templateName: template.name,
				sectionOrder: draft.sectionOrder,
				templateGuidance: approval
					? undefined
					: guidanceFromInstruction('cv', template.id, template.guidance),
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
				draftSections: approval
					? draft.sections.filter(({ id }) => id !== 'experience')
					: draft.sections,
				experienceChoices: approval
					? experienceChoices.map(({ text }, index) => ({ number: index + 1, text }))
					: undefined,
				headerLines: draft.headerLines
			}
		);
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

		const requestedOrder = value.experienceOrder;
		// These numbers are local to this exact prompt. A malformed plan cannot substitute text.
		const selected =
			Array.isArray(requestedOrder) &&
			requestedOrder.length <= experienceChoices.length &&
			requestedOrder.every(
				(number) => Number.isInteger(number) && number >= 1 && number <= experienceChoices.length
			)
				? requestedOrder.map((number) => experienceChoices[number - 1].pick)
				: [];
		const planned =
			approval && selected.length
				? await applyCvExperiencePlan(
						approval.application,
						input.profile,
						approval.snapshot.receipt,
						selected
					)
				: null;
		const canonicalProfile =
			fittedExperienceProfile && planned?.accepted
				? orderWithinFittedExperience(
						fittedExperienceProfile,
						sanitizeProfileForGenerate(planned.profile)
					)
				: fittedExperienceProfile;
		const canonical = canonicalProfile
			? canonicalCvExperience(canonicalProfile, template, lang)
			: undefined;
		const deliveryDraft = canonical
			? draft.sections.map((section) => (section.id === 'experience' ? canonical : section))
			: draft.sections;

		const headerLines = value.headerLines.slice(0, 6);
		const scoped = approval
			? scopeCvSectionProposals(deliveryDraft, value.sections, [
					...(template.id === 'harvard-college' || template.id === 'stanford-career'
						? profileEntryLines(sanitized.profile, 'languages', lang)
						: []),
					...profileEntryLines(sanitized.profile, 'skills', lang).filter(
						(_, i) =>
							skillsInText([sanitized.profile.skills[i]!], jobSpec.mustHave.join(' ')).length > 0
					)
				])
			: undefined;
		const providerSections = scoped?.accepted ?? value.sections.filter((s) => s.content.length > 8);
		const llmSections = providerSections.slice(0, 12).map((s) => ({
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

		const warnings: GenerationWarning[] = [...(scoped?.warnings ?? [])];
		if (repaired) {
			warnings.push({
				kind: 'schema_repaired',
				message: 'LLM output was repaired once to match the tailor_cv schema.'
			});
		}
		if (value.headerLines.length > 6 || providerSections.length > 12) {
			warnings.push({
				kind: 'truncated',
				message: 'Tailor output was truncated to the section and header limits.'
			});
		}

		if (
			headerLines.length < 1 ||
			(llmSections.length < 1 && !planned?.accepted && !scoped?.offered.length)
		) {
			return envelope(
				{
					...fallbackBase,
					fallbackReason: 'incomplete',
					trace: { ...traceBase, via: 'deterministic', fallbackReason: 'incomplete' }
				},
				{
					sections: draftSections,
					source: 'fallback',
					state: 'fallback',
					warnings,
					coverage,
					lang
				}
			);
		}

		const headerAudit = auditHeaderLines({
			headerLines,
			profile: sanitized.profile,
			jobSpec,
			repaired
		});
		const headerGrounded = headerAudit.supported;
		const safeHeader = approval || !headerGrounded ? draft.headerLines : headerLines;
		warnings.push(...headerAudit.warnings);
		const llmById = new Map(llmSections.map((s) => [s.id, s]));
		const draftById = new Map<string, CvDraftSection>(deliveryDraft.map((s) => [s.id, s]));
		const llmAudit = auditTailorSections({
			sections:
				scoped?.offered ??
				llmSections.map((section) => ({
					id: section.id,
					title: (section.title || draftById.get(section.id)?.heading || section.id).trim(),
					content: section.body,
					claims: section.claims
				})),
			profile: sanitized.profile,
			jobSpec,
			repaired
		});
		const profileClaims = allowlistFromProfileFacts({
			profile: sanitized.profile,
			approvedFacts: approval ? [] : (input.approvedFacts ?? [])
		});
		if (!approval) {
			if (companyBriefing.summary) profileClaims.push(companyBriefing.summary);
			profileClaims.push(...companyBriefing.themes);
		}
		const merged = scoped
			? deliveryDraft.map((source) => {
					const proposal = llmById.get(source.id);
					if (!proposal) return { ...source, source: 'draft' as const };
					if (source.id === 'summary') {
						return keepDraftSectionsWhenUngrounded(
							[source],
							[{ ...source, body: proposal.body }],
							profileClaims,
							[]
						)[0]!;
					}
					return { ...source, body: proposal.body, source: 'llm' as const };
				})
			: keepDraftSectionsWhenUngrounded(
					deliveryDraft,
					llmSections.map((s) => ({ id: s.id, body: s.body })),
					profileClaims,
					[]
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
					warnings: [...warnings, ...revertedAudit.warnings],
					coverage,
					lang
				}
			);
		}

		const usedLlm =
			Boolean(planned?.accepted) ||
			(!scoped && headerGrounded) ||
			merged.some((section) => section.source === 'llm');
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
					warnings: [...warnings, ...revertedAudit.warnings],
					coverage,
					lang
				}
			);
		}

		const preNeutralize = merged.map((section) => {
			const llm = llmById.get(section.id);
			const prior = draftById.get(section.id);
			return {
				id: section.id,
				title: (scoped
					? prior?.heading || section.id
					: llm?.title || prior?.heading || section.id
				).trim(),
				content: section.body,
				claims: section.source === 'llm' ? (llm?.claims ?? []) : []
			};
		});
		const preLang = languageMismatchWarning(sectionsTextBlob(preNeutralize), lang);
		if (preLang) warnings.push(preLang);
		const delivered = neutralizeDeliveredSections({
			sections: scoped
				? preNeutralize.filter(({ id }) => id === 'summary')
				: canonical
					? preNeutralize.filter(({ id }) => id !== 'experience')
					: preNeutralize,
			profile: sanitized.profile,
			jobSpec,
			repaired,
			draftById: new Map(deliveryDraft.map((section) => [section.id, section.body]))
		});
		for (const id of delivered.revertedIds) revertedIds.add(id);
		const extraReverted = unsupportedFromRevertedLlm(llmAudit, delivered.revertedIds);
		warnings.push(...delivered.warnings, ...revertedAudit.warnings, ...extraReverted.warnings);

		const html = assembleCvHtmlFromTailored({
			template,
			lang,
			headerLines: safeHeader,
			canonicalExperienceProfile: canonicalProfile,
			canonicalSourceProfile: fittedSourceProfile,
			sections: merged.map((section) => {
				const neutralized = delivered.sections.find((item) => item.id === section.id);
				return { ...section, body: neutralized?.content ?? section.body };
			})
		});

		// Use the export renderer's own budget. Don't ship a provider edit
		// that made a usable draft unexportable or clip rendered pages.
		if (
			template.kind === 'curated' &&
			html !== deterministic &&
			(await layoutCvHtml(html)).pages.length > MAX_CV_PAGES
		) {
			return envelope(
				{
					...fallbackBase,
					fallbackReason: 'page_limit',
					trace: { ...traceBase, via: 'deterministic', fallbackReason: 'page_limit' }
				},
				{ sections: draftSections, source: 'fallback', state: 'fallback', warnings, coverage, lang }
			);
		}

		const canonicalSection = canonical ? sectionsFromDraft([canonical])[0] : undefined;
		const deliveredById = new Map(delivered.sections.map((section) => [section.id, section]));
		let structuredSections = scoped
			? preNeutralize.map((section) =>
					section.id === 'summary'
						? (deliveredById.get(section.id) ?? section)
						: section.id === 'experience' && canonicalSection
							? canonicalSection
							: { ...section, claims: [] }
				)
			: canonicalSection
				? merged.flatMap(({ id }) => {
						const section = id === 'experience' ? canonicalSection : deliveredById.get(id);
						return section ? [section] : [];
					})
				: delivered.sections;
		structuredSections = structuredSections.map((section) =>
			appendUnsupportedClaims(section, revertedAudit.claimsBySection.get(section.id))
		);
		structuredSections = structuredSections.map((section) =>
			appendUnsupportedClaims(section, extraReverted.claimsBySection.get(section.id))
		);
		if (!headerGrounded) {
			structuredSections = [
				{
					...headerAudit.section,
					content: safeHeader.join('\n'),
					claims: headerAudit.section.claims.filter((claim) => !claim.supported)
				},
				...structuredSections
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
				sections: structuredSections,
				source: 'llm',
				state: 'ok',
				warnings,
				coverage,
				lang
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
				errorCode,
				coverage,
				lang
			}
		);
	}
}
