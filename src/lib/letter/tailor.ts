import type { LlmProvider } from '$lib/domain/ai-connection';
import {
	allowlistFromContext,
	buildLetterDeterministic,
	type LetterBuildInput,
	type BuiltLetter
} from './build';

const GUARDRAILS = [
	'You rewrite cover-letter paragraphs for clarity and fit to the job.',
	'Use ONLY facts present in the allowlist and draft paragraphs.',
	'Never invent employers, dates, titles, metrics, credentials, or awards.',
	'If something is unknown, omit it — do not guess.',
	'Keep the same language as the draft (en or pt).',
	'Return JSON only: { "paragraphs": string[] } with 4-7 short paragraphs (body only, no salutation/sign-off).'
].join(' ');

/**
 * Optional LLM polish. On failure or weak connection, returns deterministic letter.
 */
export async function tailorLetter(
	input: LetterBuildInput,
	provider: LlmProvider | null
): Promise<BuiltLetter & { via: 'deterministic' | 'llm' }> {
	const base = buildLetterDeterministic(input);
	if (!provider) {
		return { ...base, via: 'deterministic' };
	}

	const allowlist = allowlistFromContext(input);
	try {
		const result = await provider.completeJson<{ paragraphs?: string[] }>({
			messages: [
				{ role: 'system', content: GUARDRAILS },
				{
					role: 'user',
					content: JSON.stringify({
						lang: input.lang,
						jobTitle: input.job.jobTitle,
						companyName: input.job.companyName,
						allowlist,
						draftParagraphs: base.paragraphs
					})
				}
			],
			schema: {
				type: 'object',
				properties: {
					paragraphs: { type: 'array', items: { type: 'string' } }
				},
				required: ['paragraphs']
			},
			timeoutMs: 45_000
		});

		const paragraphs = (result.paragraphs ?? [])
			.map((p) => p.trim())
			.filter((p) => p.length > 20)
			.slice(0, 8);

		if (paragraphs.length < 3) {
			return { ...base, via: 'deterministic' };
		}

		// Light validation: reject paragraphs that introduce long novel tokens not near allowlist
		const safe = paragraphs.filter((p) => paragraphLooksGrounded(p, allowlist));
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

function paragraphLooksGrounded(paragraph: string, allowlist: string[]): boolean {
	if (!allowlist.length) return true;
	const lower = paragraph.toLowerCase();
	// Must overlap at least one allowlist fragment of length >= 4, OR be short connective tissue
	const hits = allowlist.filter((a) => a.length >= 4 && lower.includes(a.toLowerCase()));
	if (hits.length > 0) return true;
	// Allow short bridge sentences without proper nouns-ish content
	return paragraph.length < 120 && !/\d{4}/.test(paragraph);
}
