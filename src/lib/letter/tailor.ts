import type { LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, CompanyFact } from '$lib/domain/application';
import type { LetterTemplate } from '$lib/domain/letter-template';
import type { TailorFallbackReason } from '$lib/ai/fallback-reason';
import { getLetterTemplate, letterClose, letterSalutation } from '$lib/domain/letter-template';
import { buildLetterDeterministic, type LetterBuildInput, type BuiltLetter } from './build';
import { allowlistFromProfileJobFacts, textLooksGrounded } from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';
import { briefCompany, briefingMatchesLang } from '$lib/job/brief-company';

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
	const withTemplate: LetterBuildInput = { ...input, template };
	const base = buildLetterDeterministic(withTemplate);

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
				job: input.job,
				profile: input.profile,
				userNotes: input.userNotes,
				lang: input.lang
			},
			provider
		));

	if (!provider) {
		return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'no_provider' };
	}

	const allowlist = allowlistFromProfileJobFacts({
		profile: input.profile,
		job: input.job,
		approvedFacts: input.approvedFacts
	});
	if (companyBriefing.summary) allowlist.push(companyBriefing.summary);
	allowlist.push(...companyBriefing.themes);

	const { min, max } = template.targetParagraphs;

	try {
		const { messages, schema } = buildPrompt('tailor_letter', {
			lang: input.lang,
			templateId: template.id,
			templateName: template.name,
			templateGuidance: template.guidance,
			length: template.length,
			slots: template.slots,
			targetParagraphs: template.targetParagraphs,
			candidateName: input.profile.identity.fullName,
			candidateHeadline: input.profile.identity.headline,
			jobTitle: input.job.jobTitle,
			companyName: input.job.companyName,
			jobKeywords: input.job.keywords,
			companyBriefing: {
				summary: companyBriefing.summary,
				themes: companyBriefing.themes,
				toneNotes: companyBriefing.toneNotes
			},
			allowlist,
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
			.slice(0, max);

		if (paragraphs.length < min) {
			return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'incomplete' };
		}

		const safe = paragraphs.filter((p) => textLooksGrounded(p, allowlist));
		if (safe.length < min) {
			return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'ungrounded' };
		}

		const name =
			input.profile.identity.fullName?.trim() ||
			(input.lang === 'pt' ? 'Candidato' : 'Candidate');
		const hello = letterSalutation(template, input.lang);
		const signoff = letterClose(template, input.lang);
		const header = [
			input.profile.identity.fullName,
			input.profile.identity.headline,
			[input.profile.identity.phone, input.profile.identity.email].filter(Boolean).join(' · ')
		].filter(Boolean) as string[];

		const plainText = [
			...header,
			'',
			hello,
			'',
			...safe.flatMap((p) => [p, '']),
			signoff,
			name
		].join('\n');
		const escape = (s: string) =>
			s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		const html = [
			`<p>${header.map(escape).join('<br>')}</p>`,
			`<p>${escape(hello)}</p>`,
			...safe.map((p) => `<p>${escape(p)}</p>`),
			`<p>${escape(signoff)}<br>${escape(name)}</p>`
		].join('');

		return {
			html,
			plainText,
			paragraphs: safe,
			templateId: template.id,
			via: 'llm',
			companyBriefing
		};
	} catch {
		return { ...base, via: 'deterministic', companyBriefing, fallbackReason: 'error' };
	}
}
