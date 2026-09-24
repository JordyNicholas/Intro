/**
 * Job extract emits labeled metadata facts (`Company: X`, `Role: Y`).
 * Those are useful for briefing/UI, but must not leak into letter openers.
 */

import type { CompanyFact } from '$lib/domain/application';

const LABELED_METADATA =
	/^(Company|Role|Location|Empresa|Vaga|Cargo|Local(?:iza[cç][aã]o)?)\s*:\s*/i;

/** True when the claim is pure labeled job metadata (not narrative company copy). */
export function isLabeledMetadataClaim(claim: string): boolean {
	const t = claim.trim();
	if (!LABELED_METADATA.test(t)) return false;
	const rest = t.replace(LABELED_METADATA, '').trim();
	// Short labeled values are metadata; longer prose after a label is rare — still skip labels.
	return rest.length > 0 && rest.length <= 120 && !/[.!?].+\s/.test(rest);
}

/** Strip a leading `Company:` / `Role:` style prefix when present. */
export function stripClaimLabel(claim: string): string {
	return claim.trim().replace(LABELED_METADATA, '').trim();
}

/** Prefer narrative claims for “why this company” prose. */
export function narrativeClaims(claims: string[]): string[] {
	return claims.map((c) => c.trim()).filter((c) => c.length > 12 && !isLabeledMetadataClaim(c));
}

export type FactKind = 'metadata' | 'narrative';

export function factKind(fact: Pick<CompanyFact, 'claim'>): FactKind {
	return isLabeledMetadataClaim(fact.claim) ? 'metadata' : 'narrative';
}

export type NarrativeSection = 'user_notes' | 'company_site' | 'job_post' | 'linkedin' | 'other';

export type NarrativeGroup = {
	source: NarrativeSection;
	label: string;
	facts: CompanyFact[];
};

const NARRATIVE_SECTION_ORDER: NarrativeSection[] = [
	'user_notes',
	'company_site',
	'job_post',
	'linkedin',
	'other'
];

const NARRATIVE_SECTION_LABEL: Record<NarrativeSection, string> = {
	user_notes: 'Your notes',
	company_site: 'Company site',
	job_post: 'Job post',
	linkedin: 'LinkedIn',
	other: 'Other'
};

function narrativeSection(source: CompanyFact['sourceType']): NarrativeSection {
	if (source === 'user_notes') return 'user_notes';
	if (source === 'company_site' || source === 'about_page') return 'company_site';
	if (source === 'job_post') return 'job_post';
	if (source === 'linkedin') return 'linkedin';
	return 'other';
}

/**
 * Long LinkedIn Activity and Experience blurbs clamp on compact and medium panes.
 * The person's own note never clamps.
 */
const LONG_LINKEDIN_CLAIM = 140;

export function claimClampsUntilWide(fact: Pick<CompanyFact, 'claim' | 'sourceType'>): boolean {
	if (fact.sourceType === 'user_notes') return false;
	if (fact.sourceType !== 'linkedin') return false;
	return fact.claim.trim().length >= LONG_LINKEDIN_CLAIM;
}

/** Group narrative claims by source. Notes, then the company site, then LinkedIn. */
export function groupNarrativeBySource(facts: CompanyFact[]): NarrativeGroup[] {
	const buckets = new Map<NarrativeSection, CompanyFact[]>();
	for (const fact of facts) {
		const key = narrativeSection(fact.sourceType);
		const list = buckets.get(key) ?? [];
		list.push(fact);
		buckets.set(key, list);
	}
	const groups: NarrativeGroup[] = [];
	for (const source of NARRATIVE_SECTION_ORDER) {
		const list = buckets.get(source);
		if (!list?.length) continue;
		groups.push({
			source,
			label: NARRATIVE_SECTION_LABEL[source],
			facts: list
		});
	}
	return groups;
}

/** Split facts for UI: job-field metadata vs narrative company claims. */
export function partitionCompanyFacts(facts: CompanyFact[]): {
	metadata: CompanyFact[];
	narrative: CompanyFact[];
} {
	const metadata: CompanyFact[] = [];
	const narrative: CompanyFact[] = [];
	for (const f of facts) {
		if (factKind(f) === 'metadata') metadata.push(f);
		else narrative.push(f);
	}
	return { metadata, narrative };
}

/** Display label for a metadata claim (e.g. Company → Acme). */
export function formatMetadataFact(claim: string): { label: string; value: string } {
	const m = claim.trim().match(LABELED_METADATA);
	if (!m) return { label: 'Field', value: claim.trim() };
	const label = m[1] ?? 'Field';
	return { label, value: stripClaimLabel(claim) };
}
