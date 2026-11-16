/**
 * Shared covered / partial / gap row contract for the fit panel and the
 * generation requirement list. Status is icon + text; color on the chip is extra.
 */
import type { FitStatus } from '$lib/fit/fit-map';

export type RequirementLang = 'en' | 'pt';
export type RequirementStatus = 'covered' | 'partial' | 'gap';

export type RequirementCitation = {
	quote: string;
	source?: string;
};

export type RequirementAction = {
	href: string;
	label: string;
	hint?: string;
};

export type RequirementCitationInput =
	string | RequirementCitation | readonly (string | RequirementCitation)[] | null | undefined;

export type RequirementStatusCopy = {
	covered: string;
	partial: string;
	gap: string;
	itemAria: (requirement: string, status: string) => string;
};

const EN: RequirementStatusCopy = {
	covered: 'Covered',
	partial: 'Partial',
	gap: 'Gap',
	itemAria: (requirement, status) => `${requirement}: ${status}`
};

const PT: RequirementStatusCopy = {
	covered: 'Coberto',
	partial: 'Parcial',
	gap: 'Em falta',
	itemAria: (requirement, status) => `${requirement}: ${status}`
};

export function requirementStatusCopy(lang: RequirementLang): RequirementStatusCopy {
	return lang === 'pt' ? PT : EN;
}

export function requirementStatusFromFit(status: FitStatus): RequirementStatus {
	if (status === 'evidenced') return 'covered';
	if (status === 'weak') return 'partial';
	return 'gap';
}

export function requirementStatusLabel(
	status: RequirementStatus,
	copy: Pick<RequirementStatusCopy, 'covered' | 'partial' | 'gap'>
): string {
	if (status === 'covered') return copy.covered;
	if (status === 'partial') return copy.partial;
	return copy.gap;
}

function citationEntry(item: string | RequirementCitation): RequirementCitation | null {
	if (typeof item === 'string') {
		const quote = item.trim();
		return quote ? { quote } : null;
	}
	const quote = item.quote.trim();
	return quote ? { quote, source: item.source } : null;
}

export function requirementCitations(citation: RequirementCitationInput): RequirementCitation[] {
	if (citation == null) return [];
	const items: readonly (string | RequirementCitation)[] = Array.isArray(citation)
		? citation
		: [citation];
	const out: RequirementCitation[] = [];
	for (const item of items) {
		const entry = citationEntry(item);
		if (entry) out.push(entry);
	}
	return out;
}
