/**
 * Known gaps in #101's claim audit (`historySupports` + `auditTailorSections`).
 * Tests that encode these use `it.fails` instead of weakening the assertion.
 */
export const CLAIM_AUDIT_GAPS = {
	middotHeaders:
		'#101 historySupports is a raw folded substring, so draft lines like "Title · Company" and date ranges "2020 – 2023" do not match the space-joined history blob and become unsupported_claim false positives.',
	dateFormats:
		'#101 does not normalize PT date forms (jan. 2020 / janeiro de 2020) or month abbreviations, so a legitimate date rephrasing is flagged unsupported.',
	numbersInWords:
		'#101 metric matching is digit-literal (28%, 15%); "28 percent" / "quinze por cento" is treated as a new unsupported claim.',
	meaningPreservingSynonym:
		'#101 has no synonym table; a meaning-preserving verb swap (Apoiou→Ajudou, Led→Guided) is flagged unsupported.',
	legalSuffix:
		'#101 does not treat "Instituto Pixel, Lda." as the same entity as "Instituto Pixel".',
	groundingFallbackHidesAudit:
		'keepDraftSectionsWhenUngrounded reverts invented years/metrics/orgs before auditTailorSections, so tailorCv output never emits unsupported_claim for those mutations — the draft is silent.',
	noLangCheck:
		'#101 status.warnings has no lang_mismatch; wrong-language output is eval-only unless the eval heuristic runs.'
} as const;
