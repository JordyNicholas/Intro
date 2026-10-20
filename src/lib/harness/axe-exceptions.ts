import type { AxeException } from '$lib/testing/axe';

/**
 * Named serious/critical waivers for the /dev/harness grid.
 * Selectors use `[data-harness-cell]` — no hashed Svelte classes.
 * QA-AXE-004 (LetterEditor name) and QA-AXE-005 (BusyBar name) were fixed in U-F0-8.
 * QA-AXE-006 (dark error contrast) was cleared by M3 tokens + Uno in U-F2-2.
 */
export const HARNESS_AXE_EXCEPTIONS: readonly AxeException[] = [
	{
		id: 'QA-AXE-002',
		ruleId: 'label-content-name-mismatch',
		routeId: 'HarnessGrid',
		selector: [
			'[data-harness-cell="template-preview--default--light"] .template-preview--interactive',
			'[data-harness-cell="template-preview--default--dark"] .template-preview--interactive',
			'[data-harness-cell="template-preview--default--paper-sheet"] .template-preview--interactive',
			'[data-harness-cell="template-preview--hover--light"] .template-preview--interactive',
			'[data-harness-cell="template-preview--hover--dark"] .template-preview--interactive',
			'[data-harness-cell="template-preview--hover--paper-sheet"] .template-preview--interactive',
			'[data-harness-cell="template-picker--default--light"] .template-preview--interactive',
			'[data-harness-cell="template-picker--default--dark"] .template-preview--interactive',
			'[data-harness-cell="template-picker--default--paper-sheet"] .template-preview--interactive'
		],
		reason:
			'TemplatePreview buttons use aria-label "Preview sample CV for {name}" while visible text is the Jane Doe sample (same as templates / application-desk). Follow-up U-F0-8.'
	}
];
