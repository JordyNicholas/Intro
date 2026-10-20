import { candidateHistory, historySupports, type TailorSection } from '$lib/cv/tailor-schema';
import type { TailorCvLlmOutput } from '$lib/cv/tailor-schema';
import { buildCvDraftForPrompt } from '$lib/cv/build';
import type { TailorCvInput } from '$lib/cv/tailor';
import { sanitizeProfileForGenerate } from '$lib/profile/sanitize-for-generate';

function splitSkillTokens(content: string): string[] {
	return content
		.split(/[\n,•|/]+/)
		.map((part) => part.replace(/^[-*]\s+/, '').trim())
		.filter((part) => part.length >= 2 && part.length <= 80);
}

function claimsForSection(
	section: { id: string; content: string },
	history: ReturnType<typeof candidateHistory>
): TailorSection['claims'] {
	const lines =
		section.id === 'skills' || section.id === 'languages'
			? splitSkillTokens(section.content)
			: section.content
					.split('\n')
					.map((line) => line.replace(/^[-*•]\s+/, '').trim())
					.filter((line) => line.length >= 8);
	return lines.map((text) => {
		const match = historySupports(text, history);
		const claim: TailorSection['claims'][number] = {
			text,
			supported: Boolean(match)
		};
		if (match) claim.sourceRef = match.sourceRef;
		return claim;
	});
}

/**
 * Legitimate tailor_cv body: restates the deterministic draft with claim rows.
 * Hand-written in the sense that no live model is recorded — the draft is the source.
 */
export function buildGoldenBody(input: TailorCvInput): TailorCvLlmOutput {
	const sanitized = { ...input, profile: sanitizeProfileForGenerate(input.profile) };
	const draft = buildCvDraftForPrompt(sanitized);
	const history = candidateHistory(sanitized.profile);
	return {
		headerLines: draft.headerLines,
		sections: draft.sections.map((section) => ({
			id: section.id,
			title: section.heading,
			content: section.body,
			claims: claimsForSection({ id: section.id, content: section.body }, history)
		}))
	};
}
