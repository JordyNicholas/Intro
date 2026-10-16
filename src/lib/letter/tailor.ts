import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact } from '$lib/domain/application';
import type { LetterTemplate } from '$lib/domain/letter-template';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import { getLetterTemplate } from '$lib/domain/letter-template';
import {
	buildLetterDeterministic,
	isBulletWallParagraph,
	isSkillsInventoryParagraph,
	letterNamesJobTitle,
	renderLetterDocument,
	type LetterBuildInput,
	type BuiltLetter
} from './build';
import { jobWithUrlHints } from '$lib/job/job-url';
import {
	allowlistFromProfileJobFacts,
	keepDraftParagraphsWhenUngrounded,
	vocabAllowlistFromJobSpec
} from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import { briefCompany, briefingMatchesLang } from '$lib/job/brief-company';
import { resolveInstruction, guidanceFromInstruction } from '$lib/templates';
import { buildJobSpec } from '$lib/job/job-spec';

export type TailorLetterInput = LetterBuildInput & {
	companyBriefing?: CompanyBriefing | null;
	companyFacts?: CompanyFact[];
	userNotes?: string;
};

export type TailorLetterResult = BuiltLetter & {
	via: 'deterministic' | 'llm';
	companyBriefing?: CompanyBriefing;
	fallbackReason?: TailorFallbackReason;
};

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
	const withTemplate: LetterBuildInput = { ...input, template, job };
	const base = buildLetterDeterministic(withTemplate);
	if (base.blockedReason === 'missing_job_title') {
		return { ...base, via: 'deterministic', fallbackReason: 'incomplete' };
	}

	const facts = input.companyFacts?.length
		? input.companyFacts
		: input.approvedFacts.map((f) => ({ ...f, status: 'approved' as const }));

	const reusable = briefingMatchesLang(input.companyBriefing, input.lang)
		? input.companyBriefing!
		: null;

	const companyBriefing =
		reusable ??
		(await briefCompany(
			{
				facts,
				job,
				profile: input.profile,
				userNotes: input.userNotes,
				lang: input.lang
			},
			provider
		));

	if (!provider) {
		return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'no_provider' };
	}

	const claims = allowlistFromProfileJobFacts({
		profile: input.profile,
		job,
		approvedFacts: input.approvedFacts
	});
	if (companyBriefing.summary) claims.push(companyBriefing.summary);
	claims.push(...companyBriefing.themes);

	const { min, max } = template.targetParagraphs;

	try {
		const instruction = resolveInstruction('letter', template.id);
		const jobSpec = buildJobSpec(job);
		const vocab = vocabAllowlistFromJobSpec(jobSpec);
		const { messages, schema } = buildPrompt('tailor_letter', {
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
			draftParagraphs: base.paragraphs
		});

		const result = await provider.completeJson<{ paragraphs?: string[] }>({
			messages,
			schema,
			timeoutMs: 45_000
		});

		const paragraphs = (result.paragraphs ?? [])
			.map((p) => p.trim())
			.filter((p) => p.length > 20)
			.filter((p) => !isSkillsInventoryParagraph(p) && !isBulletWallParagraph(p))
			.slice(0, max);

		const role = job.jobTitle?.trim() ?? '';
		if (paragraphs.length < min || !letterNamesJobTitle(paragraphs, role)) {
			return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'incomplete' };
		}

		const mixed = keepDraftParagraphsWhenUngrounded(paragraphs, base.paragraphs, claims, vocab);
		const safe = mixed.map((p) => p.text);
		const usedLlm = mixed.some((p) => p.source === 'llm');
		if (!usedLlm || safe.length < min || !letterNamesJobTitle(safe, role)) {
			return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'ungrounded' };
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
			companyBriefing
		};
	} catch {
		return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'error' };
	}
}
