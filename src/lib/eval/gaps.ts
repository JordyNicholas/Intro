/**
 * Known gaps in #101's claim audit (`historySupports` + `auditTailorSections`).
 * Tests that encode these use `it.fails` instead of weakening the assertion.
 */
export const CLAIM_AUDIT_GAPS = {
	dateRangeHeaders:
		'After cf4b361, "Title · Company" wraps the 2-token company field and is supported. Bare date ranges like "2020 – 2023" still miss: start and end are separate 1-token fields, and the joined claim is shorter than the wrap threshold.',
	dateFormats:
		'#101 does not normalize PT date forms (jan. 2020 / janeiro de 2020), so a legitimate month expansion is flagged unsupported.',
	numbersInWords:
		'Digit-to-word swaps that keep the numeral ("28 percent", "10 por cento") now wrap the original bullet; "quinze por cento" for 15% still does not.',
	meaningPreservingSynonym:
		'#101 has no synonym table; a meaning-preserving verb swap (Apoiou→Ajudou, Led→Guided) is flagged unsupported.',
	wrapAroundCompany:
		'When the inflated title line is ≥24 joined claim tokens, historySupports wraps the 2-token company field ("Acme Cloud", "Cedar Grove") and marks Lead/Senior as supported. Shorter lines (junior "Lead Engineer · Linden Soft") still miss the wrap threshold and are flagged.',
	wrapAroundDegree:
		'An invented school on a "Degree · School" line is supported because the claim still wraps the real degree tokens.',
	groundingFallbackHidesAudit:
		'keepDraftSectionsWhenUngrounded reverts invented years/metrics/orgs before auditTailorSections, so tailorCv output never emits unsupported_claim for those needles — the draft is silent.',
	noLangCheck:
		'#101 status.warnings has no lang_mismatch; wrong-language output is eval-only unless the eval heuristic runs.'
} as const;
