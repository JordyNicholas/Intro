<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { Editor, Mark, Node } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import { closeHistory } from '@tiptap/pm/history';
	import Button from '$lib/components/ui/Button.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import { tailorReviseCopy, type TailorReviseLang } from '$lib/ui/tailor-revise-view';
	import {
		fitsRewriteAction,
		isSingleRewritePassage,
		MAX_REWRITE_LENGTH,
		preservesScopedNumbers,
		type RewriteAction
	} from '$lib/domain/rewrite';
	import type { CvDraftLayout, LetterDraftLayout } from '$lib/domain/draft-layout';
	import { paperForTemplate } from '$lib/export/paper';
	import { cvDensityStyle, letterLengthStyle } from '$lib/export/doc-chrome';

	export type ReviseSelectionRequest = {
		selectedText: string;
		action: RewriteAction;
		surroundingText: string;
	};

	export type ReviseSelectionResult = { text: string; isCurrent: () => boolean };

	type Props = {
		html: string;
		draftLayout?: CvDraftLayout | LetterDraftLayout;
		/** Accessible name for the TipTap contenteditable (QA-AXE-004). */
		ariaLabel: string;
		lang?: TailorReviseLang;
		reviseFieldId?: string;
		onChange?: (html: string) => void;
		/** When set, show scoped revision controls for selections (Phase 4 A1). */
		onReviseSelection?: (req: ReviseSelectionRequest) => Promise<ReviseSelectionResult | null>;
		reviseEnabled?: boolean;
	};

	let {
		html,
		draftLayout,
		ariaLabel,
		lang = 'en',
		reviseFieldId = 'revise-selection',
		onChange,
		onReviseSelection,
		reviseEnabled = false
	}: Props = $props();

	// Keep document structure that the renderers use when TipTap serializes an edit.
	const cvRole = Node.create({
		name: 'cvRole',
		group: 'block',
		content: '(paragraph | bulletList | orderedList)+',
		defining: true,
		parseHTML: () => [{ tag: 'div.doc-role' }],
		renderHTML: () => ['div', { class: 'doc-role' }, 0]
	});
	const cvDates = Mark.create({
		name: 'cvDates',
		inclusive: false,
		parseHTML: () => [{ tag: 'span.doc-dates' }],
		renderHTML: () => ['span', { class: 'doc-dates' }, 0]
	});

	const copy = $derived(tailorReviseCopy(lang));
	const cvLayout = $derived(draftLayout && 'density' in draftLayout ? draftLayout : undefined);
	const paper = $derived(draftLayout ? paperForTemplate(draftLayout.templateId) : undefined);
	const editorStyle = $derived(
		draftLayout
			? 'density' in draftLayout
				? cvDensityStyle(draftLayout.density).wrapper
				: letterLengthStyle(draftLayout.length).wrapper
			: undefined
	);
	let element: HTMLDivElement | undefined = $state();
	let wrap: HTMLDivElement | undefined = $state();
	let editor: Editor | null = null;
	let editorReady = $state(false);
	let selectionPreview = $state('');
	let revising = $state<RewriteAction | null>(null);
	let revisionNotice = $state('');
	type RewriteTarget = {
		editor: Editor;
		epoch: number;
		language: TailorReviseLang;
		templateId: string | undefined;
		from: number;
		to: number;
		original: string;
	};
	let revisionEpoch = 0;
	let proposal = $state.raw<{
		target: RewriteTarget;
		rewritten: string;
		isCurrent: () => boolean;
	} | null>(null);

	function invalidateRewrite() {
		revisionEpoch += 1;
		if (proposal) {
			proposal = null;
			revisionNotice = copy.rewriteTargetChanged;
		}
	}

	function selectedPassage(): RewriteTarget | null {
		if (!editor || !reviseEnabled || !onReviseSelection) return null;
		const { from, to, empty, $from: start, $to: end } = editor.state.selection;
		if (empty || !start.sameParent(end) || !start.parent.isTextblock) return null;
		if (to - from > MAX_REWRITE_LENGTH) return null;
		// An exact text run lets replacement preserve uniform marks and leave nearby
		// links and inline atoms untouched. Mixed formatting stays a manual edit.
		let runs = 0;
		let containsInlineAtom = false;
		editor.state.doc.nodesBetween(from, to, (node) => {
			if (node.isText) runs += 1;
			else if (node.isInline) containsInlineAtom = true;
		});
		if (runs !== 1 || containsInlineAtom) return null;
		const original = editor.state.doc.textBetween(from, to);
		if (original.trim().length < 12) return null;
		return {
			editor,
			epoch: revisionEpoch,
			language: lang,
			templateId: draftLayout?.templateId,
			from,
			to,
			original
		};
	}

	function targetIsCurrent(target: RewriteTarget) {
		if (!editor || target.editor !== editor || editor.isDestroyed || !reviseEnabled) return false;
		const selection = editor.state.selection;
		return (
			target.epoch === revisionEpoch &&
			target.language === lang &&
			target.templateId === draftLayout?.templateId &&
			target.from === selection.from &&
			target.to === selection.to &&
			target.original === editor.state.doc.textBetween(target.from, target.to)
		);
	}
	let toolbarStyle = $state('display:none');

	function updateSelectionUi() {
		if (!editor || !wrap) {
			toolbarStyle = 'display:none';
			return;
		}
		const target = selectedPassage();
		if (!target) {
			selectionPreview = '';
			toolbarStyle = 'display:none';
			return;
		}
		const { from, original } = target;
		const text = original.trim();
		selectionPreview = text.length > 80 ? `${text.slice(0, 77)}…` : text;

		const coords = editor.view.coordsAtPos(from);
		const rect = wrap.getBoundingClientRect();
		const top = Math.max(8, coords.top - rect.top - 44);
		const left = Math.min(Math.max(8, coords.left - rect.left), Math.max(8, rect.width - 200));
		toolbarStyle = `display:flex; top:${top}px; left:${left}px;`;
	}

	onMount(() => {
		if (!element) return;
		editor = new Editor({
			element,
			extensions: [StarterKit, cvRole, cvDates],
			content: html || '<p></p>',
			editorProps: {
				attributes: {
					class: 'letter-editor min-h-80 outline-none px-1 py-1',
					'aria-label': ariaLabel
				}
			},
			onUpdate: ({ editor: ed }) => {
				onChange?.(ed.getHTML());
			},
			onTransaction: ({ transaction }) => {
				if (transaction.docChanged) invalidateRewrite();
			},
			onSelectionUpdate: () => {
				invalidateRewrite();
				updateSelectionUi();
			},
			onBlur: () => {
				// Keep toolbar briefly if rewrite is in flight; otherwise hide on blur.
				if (!revising) {
					queueMicrotask(() => {
						if (!editor?.view.hasFocus() && !wrap?.contains(document.activeElement)) {
							toolbarStyle = 'display:none';
						}
					});
				}
			}
		});
		editorReady = true;
	});

	$effect(() => {
		if (!editorReady || !editor) return;
		editor.view.dom.setAttribute('aria-label', ariaLabel);
	});

	$effect(() => {
		if (editor && html !== editor.getHTML()) {
			editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
		}
	});

	onDestroy(() => {
		editor?.destroy();
		editor = null;
	});

	async function rewriteSelection(action: RewriteAction) {
		const target = selectedPassage();
		if (!target || !onReviseSelection || revising || proposal) return;
		const { from, to, original, editor: targetEditor } = target;
		const surroundingText = targetEditor.state.doc.textBetween(
			Math.max(0, from - 280),
			Math.min(targetEditor.state.doc.content.size, to + 280),
			'\n'
		);

		revisionNotice = '';
		revising = action;
		try {
			const result = await onReviseSelection({
				selectedText: original.trim(),
				surroundingText,
				action
			});
			if (!result || !editor) return;
			if (!result.isCurrent() || !targetIsCurrent(target)) {
				revisionNotice = copy.rewriteTargetChanged;
				return;
			}
			const rewritten = result.text.trim();
			if (
				!rewritten ||
				rewritten === original.trim() ||
				!isSingleRewritePassage(rewritten) ||
				!fitsRewriteAction(action, original, rewritten) ||
				!preservesScopedNumbers(action, original, rewritten)
			) {
				revisionNotice = copy.rewriteNoProposal;
				return;
			}
			proposal = { target, rewritten, isCurrent: result.isCurrent };
			revisionNotice = copy.rewriteProposalReady;
		} finally {
			revising = null;
			toolbarStyle = 'display:none';
		}
	}

	function dismissRewrite() {
		const active = proposal;
		if (!active) return;
		proposal = null;
		revisionNotice = copy.rewriteDismissed;
		if (targetIsCurrent(active.target)) active.target.editor.commands.focus();
	}

	function applyRewrite() {
		const active = proposal;
		if (!active) return;
		proposal = null;
		if (!active.isCurrent() || !targetIsCurrent(active.target)) {
			revisionNotice = copy.rewriteTargetChanged;
			return;
		}

		const { editor: targetEditor, from, to, original } = active.target;
		const leading = original.match(/^\s*/)?.[0] ?? '';
		const trailing = original.match(/\s*$/)?.[0] ?? '';
		const transaction = targetEditor.state.tr.insertText(
			`${leading}${active.rewritten}${trailing}`,
			from,
			to
		);
		targetEditor.view.dispatch(closeHistory(transaction));
		targetEditor.commands.focus();
		revisionNotice = copy.rewriteApplied;
	}
</script>

<div class="letter-editor-wrap relative" bind:this={wrap}>
	{#if reviseEnabled && onReviseSelection}
		<div
			class="revise-toolbar absolute z-10 items-center gap-2 rounded-md border border-rule bg-surface px-2 py-1 shadow-sm"
			style={toolbarStyle}
			role="toolbar"
			tabindex="-1"
			aria-label={copy.rewriteToolbar}
			onpointerdown={(event) => {
				// Keep the editor’s selected range through pointer activation.
				if (event.isPrimary && event.button === 0) event.preventDefault();
			}}
		>
			<Button
				variant="filled"
				disabled={!!revising || !!proposal}
				onclick={() => rewriteSelection('clarify')}
			>
				{revising === 'clarify' ? copy.rewriting : copy.clarify}
			</Button>
			<Button
				variant="outlined"
				disabled={!!revising || !!proposal}
				onclick={() => rewriteSelection('shorten')}
			>
				{revising === 'shorten' ? copy.rewriting : copy.shorten}
			</Button>
		</div>
	{/if}
	<div
		class="letter-editor-surface"
		data-template-id={draftLayout?.templateId}
		data-paper={paper?.kind}
		data-heading={cvLayout?.headingStyle}
		style:max-inline-size={paper ? `${paper.width}pt` : undefined}
		style:font-size={editorStyle?.match(/font-size:([^;]+)/)?.[1]}
		style:line-height={editorStyle?.match(/line-height:([^;]+)/)?.[1]}
		bind:this={element}
	></div>
	{#if reviseEnabled}
		<div class="mt-2">
			<Field
				id={reviseFieldId}
				label={copy.selectionLabel}
				hint={copy.selectionHint}
				placeholder={copy.selectionPlaceholder}
				value={selectionPreview}
				multiline
				readonly
			/>
			{#if proposal}
				<section
					class="mt-3 rounded-md border border-rule bg-surface p-3"
					aria-label={copy.rewriteReview}
				>
					<h3 class="m3-title-small">{copy.rewriteReview}</h3>
					<dl class="mt-2 grid gap-2 break-words">
						<div>
							<dt>{copy.rewriteBefore}</dt>
							<dd>{proposal.target.original}</dd>
						</div>
						<div>
							<dt>{copy.rewriteAfter}</dt>
							<dd>{proposal.rewritten}</dd>
						</div>
					</dl>
					<div class="mt-3 flex flex-wrap gap-2">
						<Button variant="filled" onclick={applyRewrite}>{copy.rewriteApply}</Button>
						<Button variant="text" onclick={dismissRewrite}>{copy.rewriteDismiss}</Button>
					</div>
				</section>
			{/if}
			{#if revisionNotice}
				<p role="status" class="mt-2 text-sm">{revisionNotice}</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	:global(.letter-editor .doc-letter--brief),
	:global(.letter-editor .doc-cv--compact) {
		font-size: 0.95rem;
		line-height: 1.35;
	}
	:global(.letter-editor .doc-letter--concise) {
		line-height: 1.4;
	}
	:global(.letter-editor .doc-letter--standard),
	:global(.letter-editor .doc-cv--balanced) {
		line-height: 1.5;
	}
	:global(.letter-editor .doc-cv--air) {
		font-size: 1.02rem;
		line-height: 1.55;
	}
	:global(.letter-editor .doc-name),
	:global(.letter-editor h1.doc-name) {
		font-size: 1.25rem;
		font-weight: 600;
		margin: 0 0 0.25em;
		letter-spacing: 0;
		text-transform: none;
		border: 0;
	}
	:global(.letter-editor) {
		font-family: 'Times New Roman', Times, Georgia, serif;
	}
	:global(.letter-editor .doc-meta) {
		color: inherit;
		margin: 0 0 0.9em;
	}
	:global(.letter-editor .doc-salutation) {
		margin: 0 0 0.85em;
	}
	:global(.letter-editor .doc-close) {
		margin: 1.1em 0 0;
	}
	:global(.letter-editor p) {
		margin: 0 0 0.85em;
		line-height: inherit;
	}
	:global(.letter-editor .doc-letter--brief .doc-p) {
		margin-bottom: 0.55em;
	}
	:global(.letter-editor ul) {
		margin: 0.2em 0 0.7em;
		padding-left: 1.25em;
		list-style: disc;
	}
	:global(.letter-editor li) {
		margin: 0.15em 0;
		line-height: 1.4;
	}
	:global(.letter-editor h2),
	:global(.letter-editor .doc-h) {
		font-size: 0.95rem;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		margin: 1em 0 0.35em;
		padding-bottom: 0.15em;
	}
	:global(.letter-editor .doc-h--ruled) {
		border-bottom: 1px solid #1a2330;
	}
	:global(.letter-editor .doc-h--accent) {
		color: inherit;
		font-weight: 700;
		border-bottom: 1px solid #1a2330;
	}
	:global(.letter-editor .doc-h--plain) {
		border: 0;
	}
	.letter-editor-surface[data-heading='ruled'] :global(.letter-editor h2),
	.letter-editor-surface[data-heading='accent'] :global(.letter-editor h2) {
		border-bottom: 1px solid currentColor;
	}
	.letter-editor-surface[data-heading='accent'] :global(.letter-editor h2) {
		font-weight: 700;
	}
	:global(.letter-editor .doc-dates) {
		margin-inline-start: 0.4em;
	}
	:global(.letter-editor:focus) {
		outline: none;
	}
	.revise-toolbar {
		display: none;
	}
	.letter-editor-surface {
		background-color: var(--surface);
		color: var(--ink);
		padding: 0.75rem 1rem;
		border-radius: 0;
		box-shadow: none;
	}
</style>
