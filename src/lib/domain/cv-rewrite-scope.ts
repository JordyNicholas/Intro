import type { Profile } from './profile';
import { foldLower } from '$lib/text/fold';

type Passage = { owner: string; text: string };

function passages(profile: Profile): Passage[] {
	return [
		...profile.experience.flatMap((role) =>
			role.bullets.map((text) => ({ owner: `experience:${role.id}`, text }))
		),
		...(profile.leadership ?? []).flatMap((role) =>
			role.bullets.map((text) => ({ owner: `leadership:${role.id}`, text }))
		),
		...profile.education.flatMap((entry) =>
			entry.details.map((text) => ({ owner: `education:${entry.id}`, text }))
		)
	];
}

function words(text: string): string[] {
	return foldLower(text).match(/[\p{L}\p{N}+#]+/gu) ?? [];
}

function contains(haystack: string, phrase: string): boolean {
	return Boolean(phrase && ` ${haystack} `.includes(` ${phrase} `));
}

/**
 * Detect literal copied proof, not a claim of semantic equivalence. An exact
 * known selection can identify its source owner; duplicate/edited selections
 * do not authorize selecting one role or borrowing facts from any other.
 */
export function cvRewriteScope(profile: Profile, selectedText: string) {
	const selection = words(selectedText).join(' ');
	const evidence = passages(profile).map(({ owner, text }) => ({
		owner,
		tokens: words(text)
	}));
	const matching = evidence.filter(({ tokens }) => contains(tokens.join(' '), selection));
	const owners = new Set(matching.map(({ owner }) => owner));
	const owner = owners.size === 1 ? [...owners][0] : undefined;
	// Treat only the selection as candidate proof, even for a uniquely matched
	// owner. Other bullets in that same role are not edit instructions either.
	return { owner, selection, evidence };
}

/** A conservative local check used on both the API and editor result. */
export function borrowsOtherCvPassage(
	profile: Profile,
	selectedText: string,
	proposal: string
): boolean {
	const { selection, evidence } = cvRewriteScope(profile, selectedText);
	const result = words(proposal).join(' ');
	const sourceWords = new Set(words(selectedText));
	for (const { tokens } of evidence) {
		if (tokens.length < 3) continue;
		const full = tokens.join(' ');
		if (contains(result, full) && !contains(selection, full)) return true;
		// Also reject a substantial literal fragment. At least two new content
		// words must be present; shared generic wording is not evidence of drift.
		for (let i = 0; i + 5 <= tokens.length; i++) {
			const part = tokens.slice(i, i + 5);
			if (new Set(part.filter((word) => word.length >= 4 && !sourceWords.has(word))).size < 2)
				continue;
			const phrase = part.join(' ');
			if (contains(result, phrase) && !contains(selection, phrase)) return true;
		}
	}
	return false;
}
