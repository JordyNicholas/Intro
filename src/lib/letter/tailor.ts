import type { LlmProvider } from '$lib/domain/ai-connection';
import {
	buildLetterDeterministic,
	type LetterBuildInput,
	type BuiltLetter
} from './build';
import { allowlistFromProfileJobFacts, textLooksGrounded } from '$lib/ai/allowlist';
import { buildPrompt } from '$lib/ai/prompts';

/**
 * Prefer LLM-tailored letter when a provider is ready; fall back to deterministic.
 */
export async function tailorLetter(
	input: LetterBuildInput,
	provider: LlmProvider | null
): Promise<BuiltLetter & { via: 'deterministic' | 'llm' }> {
	const base = buildLetterDeterministic(input);
	if (!provider) {
		return { ...base, via: 'deterministic' };
	}

	const allowlist = allowlistFromProfileJobFacts({
		profile: input.profile,
		job: input.job,
		approvedFacts: input.approvedFacts
	});

	try {
		const { messages, schema } = buildPrompt('tailor_letter', {
			lang: input.lang,
			jobTitle: input.job.jobTitle,
			companyName: input.job.companyName,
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
			.slice(0, 8);

		if (paragraphs.length < 3) {
			return { ...base, via: 'deterministic' };
		}

		const safe = paragraphs.filter((p) => textLooksGrounded(p, allowlist));
		if (safe.length < 3) {
			return { ...base, via: 'deterministic' };
		}

		const name = input.profile.identity.fullName?.trim() || 'Candidate';
		const hello = input.lang === 'en' ? 'Dear Hiring Team,' : 'Prezada equipe de seleção,';
		const signoff = input.lang === 'en' ? 'Sincerely,' : 'Atenciosamente,';
		const header = [
			input.profile.identity.fullName,
			input.profile.identity.headline,
			[input.profile.identity.phone, input.profile.identity.email].filter(Boolean).join(' · ')
		].filter(Boolean) as string[];

		const plainText = [...header, '', hello, '', ...safe.flatMap((p) => [p, '']), signoff, name].join(
			'\n'
		);
		const escape = (s: string) =>
			s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		const html = [
			`<p>${header.map(escape).join('<br>')}</p>`,
			`<p>${escape(hello)}</p>`,
			...safe.map((p) => `<p>${escape(p)}</p>`),
			`<p>${escape(signoff)}<br>${escape(name)}</p>`
		].join('');

		return { html, plainText, paragraphs: safe, via: 'llm' };
	} catch {
		return { ...base, via: 'deterministic' };
	}
}
