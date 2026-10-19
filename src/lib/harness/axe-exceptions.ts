import type { AxeException } from '$lib/testing/axe';

/**
 * Named serious/critical waivers for the /dev/harness grid.
 * Selectors are exact axe `node.target` strings. Follow-up: U-F0-8.
 */
export const HARNESS_AXE_EXCEPTIONS: readonly AxeException[] = [
	{
		id: 'QA-AXE-002',
		ruleId: 'label-content-name-mismatch',
		routeId: 'HarnessGrid',
		selector: [
			'div[data-harness-component="template-preview"][data-harness-state="default"][data-harness-theme="light"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-component="template-preview"][data-harness-state="default"][data-harness-theme="dark"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-component="template-preview"][data-harness-state="default"][data-harness-theme="paper-sheet"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-cell="template-preview--hover--light"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-cell="template-preview--hover--dark"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-component="template-preview"][data-harness-state="hover"][data-harness-theme="paper-sheet"] > .harness-cell__body.svelte-17os1qu > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-component="template-picker"][data-harness-state="default"][data-harness-theme="light"] > .harness-cell__body.svelte-17os1qu > .space-y-4 > .flex-col.gap-4.sm\\:flex-row > .shrink-0.space-y-1 > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-cell="template-picker--default--dark"] > .harness-cell__body.svelte-17os1qu > .space-y-4 > .flex-col.gap-4.sm\\:flex-row > .shrink-0.space-y-1 > .template-preview--interactive.template-preview[data-heading="ruled"]',
			'div[data-harness-component="template-picker"][data-harness-state="default"][data-harness-theme="paper-sheet"] > .harness-cell__body.svelte-17os1qu > .space-y-4 > .flex-col.gap-4.sm\\:flex-row > .shrink-0.space-y-1 > .template-preview--interactive.template-preview[data-heading="ruled"]'
		],
		reason:
			'TemplatePreview buttons use aria-label "Preview sample CV for {name}" while visible text is the Jane Doe sample (same as templates / application-desk). Follow-up U-F0-8.'
	},
	{
		id: 'QA-AXE-004',
		ruleId: 'aria-input-field-name',
		routeId: 'HarnessGrid',
		selector: [
			'div[data-harness-cell="letter-editor--default--light"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor',
			'div[data-harness-cell="letter-editor--default--dark"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor',
			'div[data-harness-component="letter-editor"][data-harness-state="default"][data-harness-theme="paper-sheet"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor',
			'div[data-harness-cell="letter-editor--empty--light"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor',
			'div[data-harness-cell="letter-editor--empty--dark"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor',
			'div[data-harness-component="letter-editor"][data-harness-state="empty"][data-harness-theme="paper-sheet"] > .harness-cell__body.svelte-17os1qu > .p-3.paper-sheet > .letter-editor-wrap.relative > .letter-editor-surface.svelte-176l7aj > .tiptap.ProseMirror.letter-editor'
		],
		reason: 'TipTap contenteditable in LetterEditor has no accessible name. Follow-up U-F0-8.'
	},
	{
		id: 'QA-AXE-005',
		ruleId: 'aria-progressbar-name',
		routeId: 'HarnessGrid',
		selector: [
			'div[data-harness-cell="busy-bar--loading--light"] > .harness-cell__body.svelte-17os1qu > .busy-bar.motion-indicator[role="progressbar"]',
			'div[data-harness-cell="busy-bar--loading--dark"] > .harness-cell__body.svelte-17os1qu > .busy-bar.motion-indicator[role="progressbar"]',
			'div[data-harness-cell="busy-bar--loading--paper-sheet"] > .harness-cell__body.svelte-17os1qu > .busy-bar.motion-indicator[role="progressbar"]'
		],
		reason:
			'BusyBar exposes role="progressbar" with aria-valuetext but no accessible name. Follow-up U-F0-8.'
	},
	{
		id: 'QA-AXE-006',
		ruleId: 'color-contrast',
		routeId: 'HarnessGrid',
		selector: [
			'div[data-harness-cell="field-input--error--dark"] > .harness-cell__body.svelte-17os1qu > label > .status-note[data-tone="fail"][role="alert"] > .status-note__label',
			'div[data-harness-cell="chip-btn--error--dark"] > .harness-cell__body.svelte-17os1qu > .border-danger.text-danger.chip-btn'
		],
		reason:
			'Danger ink on the dark desk fails contrast on the field-input error label and the error chip. Follow-up U-F0-8.'
	}
];
