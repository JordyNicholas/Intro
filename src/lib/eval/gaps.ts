/**
 * Known gaps in #101's claim audit (`historySupports` + `auditTailorSections`).
 * Tests that encode these use `it.fails` instead of weakening the assertion.
 */
export const CLAIM_AUDIT_GAPS = {
	dateFormats:
		'#101 does not normalize PT date forms (jan. 2020 / janeiro de 2020), so a legitimate month expansion is flagged unsupported.',
	numbersInWords:
		'Digit-to-word swaps that keep the numeral ("28 percent", "10 por cento") now wrap the original bullet; "quinze por cento" for 15% still does not.',
	meaningPreservingSynonym:
		'#101 has no synonym table; a meaning-preserving verb swap (Apoiou→Ajudou, Led→Guided) is flagged unsupported.',
	noLangCheck:
		'#101 status.warnings has no lang_mismatch; wrong-language output is eval-only unless the eval heuristic runs.',
	crossEntryB2d:
		'#101 B2d remainder: a Title · Org line still supports when each middot part matches a different job entry (Senior Software Engineer · Acme Cloud).'
} as const;
