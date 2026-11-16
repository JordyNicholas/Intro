import {
	candidateHistory,
	historySupports,
	historyTokens,
	WRAP_STOPWORDS,
	type HistoryEntry
} from '$lib/cv/tailor-schema';
import type { Profile } from '$lib/domain/profile';
import type { RequirementStatus } from '$lib/ux/requirement-status-copy';

export type { RequirementStatus };

/** Per-requirement coverage against candidate history — generation-free. */
export type RequirementCoverage = {
	requirement: string;
	status: RequirementStatus;
	quote?: string;
};

const QUOTE_MAX = 160;

function clipQuote(text: string): string {
	const trimmed = text.replace(/\s+/g, ' ').trim();
	if (trimmed.length <= QUOTE_MAX) return trimmed;
	return `${trimmed.slice(0, QUOTE_MAX - 1).trimEnd()}…`;
}

function significantTokens(requirement: string): string[] {
	return historyTokens(requirement).filter((token) => !WRAP_STOPWORDS.has(token));
}

function bestQuote(
	tokens: readonly string[],
	history: HistoryEntry[]
): { hits: number; quote?: string } {
	let bestHits = 0;
	let quote: string | undefined;
	for (const entry of history) {
		const haystack = new Set(historyTokens(entry.text));
		const hits = tokens.filter((token) => haystack.has(token)).length;
		if (hits > bestHits) {
			bestHits = hits;
			quote = clipQuote(entry.text);
		}
	}
	return { hits: bestHits, quote };
}

export function coverRequirement(
	requirement: string,
	history: HistoryEntry[]
): RequirementCoverage {
	const trimmed = requirement.trim();
	if (!trimmed) return { requirement, status: 'gap' };

	const full = historySupports(trimmed, history);
	if (full) {
		return { requirement: trimmed, status: 'covered', quote: clipQuote(full.text) };
	}

	const tokens = significantTokens(trimmed);
	if (!tokens.length) return { requirement: trimmed, status: 'gap' };

	const { hits, quote } = bestQuote(tokens, history);
	if (hits === 0) return { requirement: trimmed, status: 'gap' };
	return { requirement: trimmed, status: 'partial', quote };
}

export function coverMustHave(
	jobSpec: { mustHave?: readonly string[] } | null | undefined,
	profile: Profile
): RequirementCoverage[] {
	const items = jobSpec?.mustHave ?? [];
	if (!items.length) return [];
	const history = candidateHistory(profile);
	return items.map((requirement) => coverRequirement(requirement, history));
}
