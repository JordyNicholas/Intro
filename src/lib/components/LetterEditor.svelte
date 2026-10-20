<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';
	import Button from '$lib/components/ui/Button.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import { tailorReviseCopy, type TailorReviseLang } from '$lib/ui/tailor-revise-view';

	export type ReviseSelectionRequest = {
		selectedText: string;
		surroundingText: string;
	};

	type Props = {
		html: string;
		/** Accessible name for the TipTap contenteditable (QA-AXE-004). */
		ariaLabel: string;
		lang?: TailorReviseLang;
		reviseFieldId?: string;
		onChange?: (html: string) => void;
		/** When set, show a Rewrite control for selections (Phase 4 A1). */
		onReviseSelection?: (req: ReviseSelectionRequest) => Promise<string | null>;
		reviseEnabled?: boolean;
	};

	let {
		html,
		ariaLabel,
		lang = 'en',
		reviseFieldId = 'revise-selection',
		onChange,
		onReviseSelection,
		reviseEnabled = false
	}: Props = $props();

	const copy = $derived(tailorReviseCopy(lang));
	let element: HTMLDivElement | undefined = $state();
	let wrap: HTMLDivElement | undefined = $state();
	let editor: Editor | null = null;
	let editorReady = $state(false);
	let hasSelection = $state(false);
	let selectionPreview = $state('');
	let revising = $state(false);
	let toolbarStyle = $state('display:none');

	function updateSelectionUi() {
		if (!editor || !wrap) {
			hasSelection = false;
			toolbarStyle = 'display:none';
			return;
		}
		const { from, to, empty } = editor.state.selection;
		if (empty || !reviseEnabled || !onReviseSelection) {
			hasSelection = false;
			toolbarStyle = 'display:none';
			return;
		}
		const text = editor.state.doc.textBetween(from, to, '\n').trim();
		if (text.length < 12) {
			hasSelection = false;
			toolbarStyle = 'display:none';
			return;
		}
		hasSelection = true;
		selectionPreview = text.length > 80 ? `${text.slice(0, 77)}…` : text;

		const coords = editor.view.coordsAtPos(from);
		const rect = wrap.getBoundingClientRect();
		const top = Math.max(8, coords.top - rect.top - 44);
		const left = Math.min(Math.max(8, coords.left - rect.left), Math.max(8, rect.width - 140));
		toolbarStyle = `display:flex; top:${top}px; left:${left}px;`;
	}

	onMount(() => {
		if (!element) return;
		editor = new Editor({
			element,
			extensions: [StarterKit],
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
			onSelectionUpdate: () => {
				updateSelectionUi();
			},
			onBlur: () => {
				// Keep toolbar briefly if rewrite is in flight; otherwise hide on blur.
				if (!revising) {
					queueMicrotask(() => {
						if (!editor?.view.hasFocus()) {
							hasSelection = false;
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
	});

	async function rewriteSelection() {
		if (!editor || !onReviseSelection || revising) return;
		const { from, to, empty } = editor.state.selection;
		if (empty) return;
		const selectedText = editor.state.doc.textBetween(from, to, '\n').trim();
		if (selectedText.length < 12) return;

		const surroundingText = editor.state.doc.textBetween(
			Math.max(0, from - 280),
			Math.min(editor.state.doc.content.size, to + 280),
			'\n'
		);

		revising = true;
		try {
			const rewritten = await onReviseSelection({ selectedText, surroundingText });
			if (!rewritten || !editor) return;
			const { from: a, to: b } = editor.state.selection;
			editor
				.chain()
				.focus()
				.command(({ tr, dispatch }) => {
					if (dispatch) {
						tr.insertText(rewritten, a, b);
						dispatch(tr);
					}
					return true;
				})
				.run();
			onChange?.(editor.getHTML());
		} finally {
			revising = false;
			hasSelection = false;
			toolbarStyle = 'display:none';
		}
	}
</script>

<div class="letter-editor-wrap relative" bind:this={wrap}>
	{#if reviseEnabled && onReviseSelection}
		<div
			class="revise-toolbar absolute z-10 items-center gap-2 rounded-md border border-rule bg-surface px-2 py-1 shadow-sm"
			style={toolbarStyle}
			role="toolbar"
			aria-label={copy.rewriteToolbar}
		>
			<Button variant="filled" disabled={revising} onclick={rewriteSelection}>
				{revising ? copy.rewriting : copy.rewrite}
			</Button>
			{#if hasSelection && selectionPreview}
				<span class="max-w-40 truncate text-[10px] text-ink-muted" title={selectionPreview}
					>{selectionPreview}</span
				>
			{/if}
		</div>
	{/if}
	<div class="letter-editor-surface" bind:this={element}></div>
	{#if reviseEnabled}
		<div class="mt-2">
			<Field
				id={reviseFieldId}
				label={copy.selectionLabel}
				hint={copy.selectionHint}
				placeholder={copy.selectionPlaceholder}
				value={selectionPreview}
				multiline
				disabled
			/>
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
