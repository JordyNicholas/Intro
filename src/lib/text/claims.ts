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
