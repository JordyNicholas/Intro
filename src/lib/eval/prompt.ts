import type { BuiltPrompt } from '$lib/ai/prompts';
import { buildPrompt } from '$lib/ai/prompts';
import { allowlistFromProfileJobFacts } from '$lib/ai/allowlist';
import { guidanceFromInstruction, resolveInstruction } from '$lib/templates';
import { buildCvDraftForPrompt } from '$lib/cv/build';
import type { TailorCvInput } from '$lib/cv/tailor';
import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';
import { briefingMatchesLang } from '$lib/job/brief-company';

/**
 * Rebuild the tailor_cv prompt the same way `tailorCv` does, so cassette keys
 * (`step` + `promptHash`) stay aligned with production. Does not call the LLM.
 */
export function buildEvalTailorPrompt(input: TailorCvInput): BuiltPrompt {
	const sanitized = { ...input, profile: sanitizeProfileForGenerate(input.profile) };
	const draft = buildCvDraftForPrompt(sanitized);
	const lang = draft.lang;
	const job = input.job ?? { source: 'paste' as const, rawText: '', keywords: [] };
	const facts = input.companyFacts?.length
		? input.companyFacts
		: (input.approvedFacts ?? []).map((f) => ({ ...f, status: 'approved' as const }));
	const companyBriefing = briefingMatchesLang(input.companyBriefing, lang)
		? input.companyBriefing!
		: {
				summary: '',
				themes: [] as string[],
				via: 'deterministic' as const,
				lang
			};

	const claims = allowlistFromProfileJobFacts({
		profile: sanitized.profile,
		job,
		approvedFacts: facts
	});
	if (companyBriefing.summary) claims.push(companyBriefing.summary);
	claims.push(...companyBriefing.themes);

	const instruction = resolveInstruction('cv', input.template.id);
	const jobSpec = resolvePromptJobSpec(job, sanitized.jobSpec);
	return buildPrompt('tailor_cv', {
		lang,
		templateId: input.template.id,
		templateName: input.template.name,
		sectionOrder: draft.sectionOrder,
		templateGuidance: guidanceFromInstruction('cv', input.template.id, input.template.guidance),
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
}
