import * as v from 'valibot';
import {
	fitsRewriteAction,
	isSingleRewritePassage,
	preservesScopedNumbers,
	type RewriteAction
} from '$lib/domain/rewrite';
import { preservesCvRewriteQualifiers } from '$lib/domain/rewrite-qualifiers';
import { borrowsOtherCvPassage } from '$lib/domain/cv-rewrite-scope';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type {
	ApplicationJobSpec,
	CompanyBriefing,
	CompanyFact,
	JobTarget
} from '$lib/domain/application';
import type { Profile } from '$lib/domain/profile';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import {
	errorCodeFrom,
	type GenerationErrorCode,
	type GenerationTrace
} from '$lib/ai/generation-trace';
import {
	allowlistFromProfileFacts,
	allowlistFromProfileJobFacts,
	skillVocabFromJobSpec,
	textLooksGrounded,
	vocabAllowlistFromJobSpec
} from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import { candidateHistory } from '$lib/cv/tailor-schema';
import type { JobSpec } from '$lib/job/job-spec';
import { containsCvTerm, skillsInText } from '$lib/cv/keywords';

const RewriteProposalSchema = v.strictObject({
	text: v.pipe(v.string(), v.trim(), v.check(isSingleRewritePassage))
});

export type ReviseInPlaceInput = {
	profile: Profile;
	job: JobTarget;
	approvedFacts: CompanyFact[];
	companyBriefing?: CompanyBriefing | null;
	lang: 'en' | 'pt';
	documentKind: 'letter' | 'cv';
	action?: RewriteAction;
	selectedText: string;
	surroundingText?: string;
	templateId?: string;
	letterTemplateId?: string;
	jobSpec?: ApplicationJobSpec | JobSpec | null;
	signal?: AbortSignal;
};

export type ReviseInPlaceResult = {
	text: string;
	via: 'llm' | 'unchanged';
	fallbackReason?: TailorFallbackReason;
	errorCode?: GenerationErrorCode;
	trace?: GenerationTrace;
};

/**
 * One-shot grounded rewrite of a selected draft span. No chat — keep original on failure.
 */
export async function reviseInPlace(
	input: ReviseInPlaceInput,
	provider: LlmProvider | null
): Promise<ReviseInPlaceResult> {
	const selected = input.selectedText.trim();
	const cv = input.documentKind === 'cv';
	const action = input.action ?? 'rewrite';
	if (selected.length < 12) {
		return { text: input.selectedText, via: 'unchanged', fallbackReason: 'incomplete' };
	}

	if (!provider) {
		return { text: input.selectedText, via: 'unchanged', fallbackReason: 'no_provider' };
	}

	const claims = allowlistFromProfileJobFacts({
		profile: input.profile,
		job: input.job,
		approvedFacts: input.approvedFacts
	});
	if (input.companyBriefing?.summary) claims.push(input.companyBriefing.summary);
	claims.push(...(input.companyBriefing?.themes ?? []));
	const candidateFacts = allowlistFromProfileFacts({
		profile: input.profile,
		approvedFacts: input.approvedFacts
	});
	if (input.companyBriefing?.summary) candidateFacts.push(input.companyBriefing.summary);
	candidateFacts.push(...(input.companyBriefing?.themes ?? []));

	const startedAt = Date.now();
	let promptVersion: string | undefined;
	let promptHash: string | undefined;
	try {
		const instructionKind = input.documentKind === 'cv' ? 'cv' : 'letter';
		const instructionId = instructionKind === 'cv' ? input.templateId : input.letterTemplateId;
		const instruction = resolveInstruction(instructionKind, instructionId);
		const jobSpec = resolvePromptJobSpec(input.job, input.jobSpec);
		const vacancyTerms =
			input.documentKind === 'letter'
				? [input.job.jobTitle, input.job.companyName, input.job.location].filter(
						(item): item is string => Boolean(item)
					)
				: [];
		const vocab =
			input.documentKind === 'letter'
				? skillVocabFromJobSpec(jobSpec, vacancyTerms)
				: vocabAllowlistFromJobSpec(jobSpec);
		const retainTerms =
			input.documentKind === 'cv' && action === 'shorten'
				? skillsInText(
						input.profile.skills,
						[input.job.rawText, ...jobSpec.keywords, ...jobSpec.mustHave].join(' ')
					).filter((term) => containsCvTerm(selected, term))
				: [];
		const built = buildPrompt('revise_in_place', {
			lang: input.lang,
			documentKind: input.documentKind,
			action,
			selectedText: selected,
			retainTerms,
			surroundingText: cv ? undefined : input.surroundingText?.trim() || undefined,
			templateGuidance: guidanceFromInstruction(instructionKind, instructionId),
			templateInstruction: instruction?.body,
			candidateName: cv ? undefined : input.profile.identity.fullName,
			candidateHeadline: cv ? undefined : input.profile.identity.headline,
			jobTitle: input.job.jobTitle,
			companyName: input.job.companyName,
			jobKeywords: jobSpec.keywords,
			jobSpec,
			companyBriefing:
				!cv && input.companyBriefing
					? {
							summary: input.companyBriefing.summary,
							themes: input.companyBriefing.themes,
							toneNotes: input.companyBriefing.toneNotes
						}
					: undefined,
			allowlist: cv ? [selected] : claims
		});
		promptVersion = built.version;
		promptHash = built.hash;

		const result = await provider.completeJson<unknown>({
			messages: built.messages,
			schema: built.schema,
			timeoutMs: 45_000,
			signal: input.signal
		});

		const latencyMs = Math.max(0, Date.now() - startedAt);
		const parsed = v.safeParse(RewriteProposalSchema, result, { abortEarly: true });
		if (!parsed.success) {
			throw Object.assign(new Error('Invalid rewrite proposal.'), { code: 'schema_invalid' });
		}
		const rewritten = parsed.output.text;
		if (
			rewritten === selected ||
			rewritten.length < 12 ||
			!fitsRewriteAction(action, selected, rewritten)
		) {
			return {
				text: input.selectedText,
				via: 'unchanged',
				fallbackReason: 'incomplete',
				trace: {
					step: 'revise_in_place',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs,
					via: 'unchanged',
					fallbackReason: 'incomplete'
				}
			};
		}
		if (
			!preservesScopedNumbers(
				cv && action === 'rewrite' ? 'clarify' : action,
				selected,
				rewritten
			) ||
			(cv &&
				(!preservesCvRewriteQualifiers(selected, rewritten) ||
					borrowsOtherCvPassage(input.profile, selected, rewritten))) ||
			retainTerms.some((term) => !containsCvTerm(rewritten, term)) ||
			(cv &&
				skillsInText(input.profile.skills, rewritten).some(
					(term) => !containsCvTerm(selected, term)
				)) ||
			!textLooksGrounded(
				rewritten,
				claims,
				vocab,
				input.documentKind === 'letter' ? candidateFacts : claims,
				vacancyTerms,
				input.documentKind === 'letter'
					? allowlistFromProfileFacts({ profile: input.profile, approvedFacts: [] })
					: claims,
				input.documentKind === 'letter' ? candidateHistory(input.profile) : undefined
			)
		) {
			return {
				text: input.selectedText,
				via: 'unchanged',
				fallbackReason: 'ungrounded',
				trace: {
					step: 'revise_in_place',
					promptVersion: built.version,
					promptHash: built.hash,
					providerId: provider.id,
					latencyMs,
					via: 'unchanged',
					fallbackReason: 'ungrounded'
				}
			};
		}

		return {
			text: rewritten,
			via: 'llm',
			trace: {
				step: 'revise_in_place',
				promptVersion: built.version,
				promptHash: built.hash,
				providerId: provider.id,
				latencyMs,
				via: 'llm'
			}
		};
	} catch (err) {
		const errorCode = errorCodeFrom(err);
		return {
			text: input.selectedText,
			via: 'unchanged',
			fallbackReason: 'error',
			errorCode,
			trace:
				promptVersion && promptHash
					? {
							step: 'revise_in_place',
							promptVersion,
							promptHash,
							providerId: provider.id,
							latencyMs: Math.max(0, Date.now() - startedAt),
							via: 'unchanged',
							fallbackReason: 'error',
							errorCode
						}
					: undefined
		};
	}
}
