import type { AxeException } from '$lib/testing/axe';

/**
 * Named serious/critical waivers for the /dev/harness grid.
 * Selectors use `[data-harness-cell]` — no hashed Svelte classes.
 * Follow-up: U-F0-8.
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
	},
	{
		id: 'QA-AXE-004',
		ruleId: 'aria-input-field-name',
		routeId: 'HarnessGrid',
		selector: [
			'[data-harness-cell="letter-editor--default--light"] .tiptap.ProseMirror.letter-editor',
			'[data-harness-cell="letter-editor--default--dark"] .tiptap.ProseMirror.letter-editor',
			'[data-harness-cell="letter-editor--default--paper-sheet"] .tiptap.ProseMirror.letter-editor',
			'[data-harness-cell="letter-editor--empty--light"] .tiptap.ProseMirror.letter-editor',
			'[data-harness-cell="letter-editor--empty--dark"] .tiptap.ProseMirror.letter-editor',
			'[data-harness-cell="letter-editor--empty--paper-sheet"] .tiptap.ProseMirror.letter-editor'
		],
		reason: 'TipTap contenteditable in LetterEditor has no accessible name. Follow-up U-F0-8.'
	},
	{
		id: 'QA-AXE-005',
		ruleId: 'aria-progressbar-name',
		routeId: 'HarnessGrid',
		selector: [
			'[data-harness-cell="busy-bar--loading--light"] .busy-bar',
			'[data-harness-cell="busy-bar--loading--dark"] .busy-bar',
			'[data-harness-cell="busy-bar--loading--paper-sheet"] .busy-bar'
		],
		reason:
			'BusyBar exposes role="progressbar" with aria-valuetext but no accessible name. Follow-up U-F0-8.'
	},
	{
		id: 'QA-AXE-006',
		ruleId: 'color-contrast',
		routeId: 'HarnessGrid',
		selector: ['[data-harness-cell="chip-btn--error--dark"] .chip-btn'],
		reason:
			'M3 tokens cleared the field-input error label. The error chip still fails in this component test (native dark button face vs --danger, 3.13:1). Product Uno bg-transparent on --canvas is AA. Follow-up U-F0-8.'
	}
];
