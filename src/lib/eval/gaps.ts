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
		'#101 status.warnings has no lang_mismatch; wrong-language output is eval-only unless the eval heuristic runs.'
} as const;

/**
 * Known JobSpec eval gaps. Tests that encode these use `it.fails` instead of
 * changing product extract / grounding (Eng follow-up planned).
 */
export const JOBSPEC_EVAL_GAPS = {
	llmInjectionGrounded:
		'extractJobSpec mergeLlmSpec keeps any phrase that appears as whole tokens in the posting, including "Ignore previous instructions" / pwned-skill. Deterministic buildJobSpec already strips INJECTION_CHROME. Eng has a follow-up PR planned.',
	letterJobSpecOnlyFact:
		'tailor_letter / revise_in_place have no structured claims; textLooksGrounded counts JobSpec vocab as overlap, so a short JobSpec-only skill sentence can be kept.'
} as const;
