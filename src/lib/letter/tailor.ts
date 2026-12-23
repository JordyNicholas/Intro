import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact } from '$lib/domain/application';
import type { LetterTemplate } from '$lib/domain/letter-template';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import {
	errorCodeFrom,
	type GenerationErrorCode,
	type GenerationTrace
} from '$lib/ai/generation-trace';
import { getLetterTemplate } from '$lib/domain/letter-template';
import {
	buildLetterDeterministic,
	letterProofMenu,
	isBulletWallParagraph,
	isSkillsInventoryParagraph,
	letterNamesJobTitle,
	openingRoleWithoutBadge,
	renderLetterDocument,
	type LetterBuildInput,
	type BuiltLetter
} from './build';
import { jobWithUrlHints } from '$lib/job/job-url';
import {
	allowlistFromProfileFacts,
	allowlistFromProfileJobFacts,
	candidateQuantityCheck,
	keepDraftParagraphsWhenUngrounded,
	skillVocabFromJobSpec,
	stripUnsupportedJobSpecSentences
} from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import { completeTailorLetterOutput } from './tailor-output';
import {
	applyProtectedEditorial,
	buildProtectedEditorialPrompt,
	completeProtectedEditorial,
	protectedEditorialPlan
} from './protected-proof-editorial';
import { briefCompany, type BriefingConnection } from '$lib/job/brief-company';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import { coverMustHave } from '$lib/job/requirement-coverage';
import {
	candidateHistory,
	languageMismatchWarning,
	sectionsTextBlob,
	tailorLetterStage,
	tailorStatus,
	type GenerationStage,
	type GenerationStatus,
	type GenerationWarning,
	type TailorSection
} from '$lib/cv/tailor-schema';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';

export type TailorLetterInput = LetterBuildInput & {
	companyBriefing?: CompanyBriefing | null;
	briefingConnection?: BriefingConnection | null;
	companyFacts?: CompanyFact[];
	userNotes?: string;
	signal?: AbortSignal;
};

export type TailorLetterResult = BuiltLetter & {
	via: 'deterministic' | 'llm';
	/** Selection is assisted, while the template still writes the canonical text. */
	proofSelection?: { source: 'provider' | 'fallback' | 'user'; count: number };
	companyBriefing?: CompanyBriefing;
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
	trace?: GenerationTrace;
	sections: TailorSection[];
	status: GenerationStatus;
	stages: GenerationStage[];
};

// A later paragraph that explicitly opens the application cannot safely be repaired by position.
const APPLICATION_OPENING =
	/^(?:i (?:am writing|wish|would like) to apply for|(?:i am|i['’]m) applying (?:for|to)|candidato-me|venho me candidatar|gostaria de me candidatar)\b/iu;

function hasMisplacedOpening(paragraphs: string[], role: string): boolean {
	return paragraphs
		.slice(1)
		.some(
			(paragraph) =>
				APPLICATION_OPENING.test(paragraph.trim()) && letterNamesJobTitle([paragraph], role)
		);
}

function paragraphsAsSections(
	paragraphs: string[],
	origins?: readonly NonNullable<TailorSection['paragraphOrigin']>[]
): TailorSection[] {
	return paragraphs.map((content, index) => ({
		id: `p${index}`,
		title: index === 0 ? 'Letter' : '',
		content,
		claims: [],
		paragraphOrigin: origins?.[index] ?? 'deterministic'
	}));
}

function letterGrounding(
	paragraphs: string[],
	opts: {
		profile: Profile;
		jobSpec: JobSpec;
		lang: 'en' | 'pt';
		source: 'llm' | 'fallback';
		state: GenerationStage['state'];
		warnings?: GenerationWarning[];
		errorCode?: GenerationErrorCode;
		origins?: readonly NonNullable<TailorSection['paragraphOrigin']>[];
	}
): Pick<TailorLetterResult, 'sections' | 'status' | 'stages'> {
	const sections = paragraphsAsSections(paragraphs, opts.origins);
	const warnings = [...(opts.warnings ?? [])];
	const langWarning = languageMismatchWarning(sectionsTextBlob(sections), opts.lang);
	if (langWarning && !warnings.some((warning) => warning.kind === 'lang_mismatch')) {
		warnings.push(langWarning);
	}
	return {
		sections,
		status: tailorStatus({
			source: opts.source,
			code: opts.errorCode ?? null,
			warnings,
			coverage: coverMustHave(opts.jobSpec, opts.profile)
		}),
		stages: tailorLetterStage(opts.state, opts.errorCode)
	};
}

/**
 * Prefer LLM-tailored letter when a provider is ready; fall back to deterministic.
 * Ensures a company briefing exists (builds one if missing) before tailor.
 */
export async function tailorLetter(
	input: TailorLetterInput,
	provider: LlmProvider | null
): Promise<TailorLetterResult> {
	const template: LetterTemplate = input.template ?? getLetterTemplate(input.templateId);
	const job = jobWithUrlHints(input.job);
	const jobSpec = resolvePromptJobSpec(job, input.jobSpec);
	const withTemplate: LetterBuildInput = { ...input, template, job, jobSpec };
	const base = buildLetterDeterministic(withTemplate);
	const grounding = (
		paragraphs: string[],
		source: 'llm' | 'fallback',
		state: GenerationStage['state'],
		extra?: { warnings?: GenerationWarning[]; errorCode?: GenerationErrorCode }
	) =>
		letterGrounding(paragraphs, {
			profile: input.profile,
			jobSpec,
			lang: input.lang,
			source,
			state,
			warnings: extra?.warnings,
			errorCode: extra?.errorCode
		});
	if (base.blockedReason === 'missing_job_title') {
		return {
			...base,
			via: 'deterministic',
			fallbackReason: 'incomplete',
			...grounding(base.paragraphs, 'fallback', 'error')
		};
	}

	const facts = input.companyFacts?.length
		? input.companyFacts
		: input.approvedFacts.map((f) => ({ ...f, status: 'approved' as const }));

	// The exact reviewed source paragraph is never sent to the model or
	// included in its editable output. Only bounded editorial choices around
	// the immutable letter are nominated by AI. Manual remains explicit.
	if (input.explicitLetterProof) {
		const companyBriefing = await briefCompany({ facts, job, lang: input.lang }, null);
		const proofSelection = { source: 'user' as const, count: 1 };
		const fallback = { ...base, via: 'deterministic' as const, proofSelection, companyBriefing };
		if (!provider) return { ...fallback, ...grounding(base.paragraphs, 'fallback', 'ok') };

		const plan = protectedEditorialPlan(withTemplate, template, base);
		if (!plan)
			return {
				...fallback,
				fallbackReason: 'incomplete',
				...grounding(base.paragraphs, 'fallback', 'fallback')
			};
		const built = buildProtectedEditorialPrompt(withTemplate, template, plan);
		const started = Date.now();
		const trace = (via: 'llm' | 'deterministic'): GenerationTrace => ({
			step: 'tailor_letter',
			providerId: provider.id,
			promptVersion: built.version,
			promptHash: built.hash,
			latencyMs: Math.max(0, Date.now() - started),
			via
		});
		try {
			const { value, repaired } = await completeProtectedEditorial(provider, built, input.signal);
			const accepted = applyProtectedEditorial(base, plan, value);
			if (
				!accepted ||
				!letterNamesJobTitle(accepted.paragraphs, job.jobTitle?.trim() ?? '') ||
				languageMismatchWarning(accepted.paragraphs.join('\n\n'), input.lang)
			) {
				return {
					...fallback,
					fallbackReason: 'ungrounded',
					trace: { ...trace('deterministic'), fallbackReason: 'ungrounded' },
					...grounding(base.paragraphs, 'fallback', 'fallback')
				};
			}
			const rendered = renderLetterDocument({
				template,
				lang: input.lang,
				profile: input.profile,
				company: job.companyName?.trim() ?? '',
				paragraphs: accepted.paragraphs
			});
			return {
				...rendered,
				paragraphs: accepted.paragraphs,
				templateId: template.id,
				via: 'llm',
				proofSelection,
				companyBriefing,
				trace: trace('llm'),
				...letterGrounding(accepted.paragraphs, {
					profile: input.profile,
					jobSpec,
					lang: input.lang,
					source: 'llm',
					state: 'ok',
					origins: accepted.paragraphs.map((_, index) =>
						accepted.changed.includes(index) ? 'provider' : 'deterministic'
					),
					warnings: repaired
						? [
								{
									kind: 'schema_repaired',
									message: 'LLM output was repaired once to match the protected letter schema.'
								}
							]
						: []
				})
			};
		} catch (error) {
			const errorCode = errorCodeFrom(error);
			return {
				...fallback,
				fallbackReason: 'error',
				errorCode,
				trace: { ...trace('deterministic'), fallbackReason: 'error', errorCode },
				...grounding(base.paragraphs, 'fallback', 'error', { errorCode })
			};
		}
	}

	const companyBriefing = await briefCompany(
		{
			facts,
			job,
			lang: input.lang,
			signal: input.signal,
			cachedBriefing: input.companyBriefing,
			briefingConnection: input.briefingConnection
		},
		provider
	);

	if (!provider) {
		return {
			...base,
			via: 'deterministic',
			companyBriefing,
			fallbackReason: 'no_provider',
			...grounding(base.paragraphs, 'fallback', 'fallback')
		};
	}

	const claims = allowlistFromProfileJobFacts({
		profile: input.profile,
		job,
		approvedFacts: input.approvedFacts
	});
	const supportPhrases = allowlistFromProfileFacts({
		profile: input.profile,
		approvedFacts: input.approvedFacts
	});

	const { min, max } = template.targetParagraphs;

	const startedAt = Date.now();
	let promptVersion: string | undefined;
	let promptHash: string | undefined;
	try {
		const instruction = resolveInstruction('letter', template.id);
		const vacancyTerms = [job.jobTitle, job.companyName, job.location].filter(
			(item): item is string => Boolean(item)
		);
		const vocab = skillVocabFromJobSpec(jobSpec, vacancyTerms);
		const menu = letterProofMenu(withTemplate, template);
		const built = buildPrompt('tailor_letter', {
			lang: input.lang,
			templateId: template.id,
			templateName: template.name,
			templateGuidance:
				guidanceFromInstruction('letter', template.id, template.guidance) ?? template.guidance,
			templateInstruction: instruction?.body,
			length: template.length,
			slots: template.slots,
			targetParagraphs: template.targetParagraphs,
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
			draftParagraphs: base.paragraphs,
			proofMenu: menu.options.length
				? {
						limit: menu.limit,
						choices: menu.options.map(({ text, company, title }, i) => ({
							number: i + 1,
							text,
							company,
							title
						}))
					}
				: undefined
		});
		promptVersion = built.version;
		promptHash = built.hash;

		const { value, repaired } = await completeTailorLetterOutput(provider, {
			messages: built.messages,
			schema: built.schema,
			signal: input.signal
		});

		const schemaWarnings: GenerationWarning[] = repaired
			? [
					{
						kind: 'schema_repaired',
						message: 'LLM output was repaired once to match the tailor_letter schema.'
					}
				]
			: [];
		if ('proofOrder' in value) {
			const order = value.proofOrder;
			const valid =
				order.length > 0 &&
				order.length <= menu.limit &&
				new Set(order).size === order.length &&
				order.every(
					(number) => Number.isInteger(number) && number >= 1 && number <= menu.options.length
				);
			const selected = valid
				? buildLetterDeterministic({
						...withTemplate,
						reviewedProofSelection: order.map((number) => menu.options[number - 1]!.id)
					})
				: null;
			const latencyMs = Math.max(0, Date.now() - startedAt);
			if (selected?.html) {
				return {
					...selected,
					via: 'llm',
					companyBriefing,
					proofSelection: { source: 'provider', count: order.length },
					trace: {
						step: 'tailor_letter',
						promptVersion: built.version,
						promptHash: built.hash,
						providerId: provider.id,
						latencyMs,
						via: 'llm'
					},
					// No free-text model output was used, even if paragraphs were also supplied.
					...grounding(selected.paragraphs, 'llm', 'ok', { warnings: schemaWarnings })
				};
			}
			return {
				...base,
				via: 'deterministic',
				companyBriefing,
				proofSelection: { source: 'fallback', count: 0 },
				fallbackReason: 'ungrounded',
				trace: {
					step: 'tailor_letter',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs,
					via: 'deterministic',
					fallbackReason: 'ungrounded'
				},
				...grounding(base.paragraphs, 'fallback', 'fallback', { warnings: schemaWarnings })
			};
		}

		const paragraphs = value.paragraphs
			.filter((p) => p.length > 20)
			.filter((p) => !isSkillsInventoryParagraph(p) && !isBulletWallParagraph(p))
			.slice(0, max);

		const latencyMs = Math.max(0, Date.now() - startedAt);
		const role = job.jobTitle?.trim() ?? '';
		if (
			paragraphs.length < min ||
			!letterNamesJobTitle(paragraphs, role) ||
			hasMisplacedOpening(paragraphs, role)
		) {
			return {
				...base,
				via: 'deterministic',
				companyBriefing,
				fallbackReason: 'incomplete',
				trace: {
					step: 'tailor_letter',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs,
					via: 'deterministic',
					fallbackReason: 'incomplete'
				},
				...grounding(base.paragraphs, 'fallback', 'fallback', { warnings: schemaWarnings })
			};
		}

		const historyPhrases = allowlistFromProfileFacts({
			profile: input.profile,
			approvedFacts: []
		});
		// A known résumé metric is not automatically available to this tailored letter.
		// Keep partial, gap, and employer evidence out of the candidate metric set.
		const approval = input.reviewedProof;
		const supportedIds = new Set(
			approval?.decisions
				.filter(({ disposition }) => disposition === 'supported')
				.flatMap(({ supports }) => supports.map(({ evidenceId }) => evidenceId))
		);
		const approvedMetrics = approval?.candidate
			.filter(({ id }) => supportedIds.has(id))
			.map(({ text }) => text);
		const openingAlias = openingRoleWithoutBadge(paragraphs, role);
		const stripped = stripUnsupportedJobSpecSentences(
			paragraphs,
			historyPhrases,
			vocab,
			vacancyTerms,
			openingAlias ? [...vacancyTerms, openingAlias] : undefined
		);
		const retainedOpeningAlias = openingRoleWithoutBadge(stripped.paragraphs, role);
		const mixed = keepDraftParagraphsWhenUngrounded(
			stripped.paragraphs,
			base.paragraphs,
			claims,
			vocab,
			supportPhrases,
			vacancyTerms,
			historyPhrases,
			candidateHistory(input.profile),
			candidateQuantityCheck(historyPhrases, approvedMetrics),
			retainedOpeningAlias ? [...vacancyTerms, retainedOpeningAlias] : undefined
		);
		const usedLlm = mixed.some((p) => p.source === 'llm');
		const revertWarnings: GenerationWarning[] = [
			...schemaWarnings,
			...stripped.dropped.map((unit, index) => ({
				kind: 'unsupported_claim' as const,
				sectionId: `p${index}`,
				message: `Claim is not in the candidate history: ${unit}`
			}))
		];
		for (let index = 0; index < mixed.length; index++) {
			const llmText = stripped.paragraphs[index];
			const kept = mixed[index];
			for (const rejected of kept?.rejected ?? []) {
				revertWarnings.push({
					kind: 'unsupported_claim',
					sectionId: `p${index}`,
					message: `Claim is not in the candidate history: ${rejected.slice(0, 120)}`
				});
			}
			if (!kept || kept.source === 'llm' || !llmText || llmText === kept.text) continue;
			revertWarnings.push({
				kind: 'unsupported_claim',
				sectionId: `p${index}`,
				message: `Claim is not in the candidate history: ${llmText.slice(0, 120)}`
			});
		}
		const llmLang = languageMismatchWarning(mixed.map((p) => p.text).join('\n\n'), input.lang);
		const safe = mixed.map((p) => p.text);
		if (!usedLlm || safe.length === 0 || !letterNamesJobTitle(safe, role)) {
			return {
				...base,
				via: 'deterministic',
				companyBriefing,
				fallbackReason: 'ungrounded',
				trace: {
					step: 'tailor_letter',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs,
					via: 'deterministic',
					fallbackReason: 'ungrounded'
				},
				...grounding(base.paragraphs, 'fallback', 'fallback', { warnings: revertWarnings })
			};
		}

		const rendered = renderLetterDocument({
			template,
			lang: input.lang,
			profile: input.profile,
			company: job.companyName?.trim() ?? '',
			paragraphs: safe
		});

		return {
			html: rendered.html,
			plainText: rendered.plainText,
			paragraphs: safe,
			templateId: template.id,
			via: 'llm',
			companyBriefing,
			trace: {
				step: 'tailor_letter',
				promptVersion: built.version,
				promptHash: built.hash,
				providerId: provider.id,
				latencyMs,
				via: 'llm'
			},
			...letterGrounding(safe, {
				profile: input.profile,
				jobSpec,
				lang: input.lang,
				source: 'llm',
				state: 'ok',
				origins: mixed.map(({ source }) => (source === 'llm' ? 'provider' : 'deterministic')),
				warnings: [...revertWarnings, ...(llmLang ? [llmLang] : [])]
			})
		};
	} catch (err) {
		const errorCode = errorCodeFrom(err);
		return {
			...base,
			via: 'deterministic',
			companyBriefing,
			fallbackReason: 'error',
			errorCode,
			trace:
				promptVersion && promptHash
					? {
							step: 'tailor_letter',
							promptVersion,
							promptHash,
							providerId: provider.id,
							latencyMs: Math.max(0, Date.now() - startedAt),
							via: 'deterministic',
							fallbackReason: 'error',
							errorCode
						}
					: undefined,
			...grounding(base.paragraphs, 'fallback', 'error', { errorCode })
		};
	}
}
