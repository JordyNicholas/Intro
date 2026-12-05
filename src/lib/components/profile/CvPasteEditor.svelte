<script lang="ts">
	import { onMount } from 'svelte';
	import type { Editor } from '@tiptap/core';
	import type { ApplicationLang } from '$lib/domain/application';

	let {
		label,
		placeholder,
		lang,
		disabled,
		text = $bindable(''),
		html = $bindable('')
	}: {
		label: string;
		placeholder: string;
		lang: ApplicationLang;
		disabled: boolean;
		text?: string;
		html?: string;
	} = $props();

	const id = $props.id();
	let surface: HTMLDivElement;
	let editor: Editor | undefined;
	let ready = $state(false);
	let revision = $state(0);
	let empty = $state(true);
	const pt = $derived(lang === 'pt');
	const tools = $derived([
		{ key: 'bold', label: pt ? 'Negrito' : 'Bold', symbol: 'B' },
		{ key: 'italic', label: pt ? 'Itálico' : 'Italic', symbol: 'I' },
		{ key: 'heading', label: pt ? 'Título de seção' : 'Section heading', symbol: 'H' },
		{ key: 'bulletList', label: pt ? 'Lista com marcadores' : 'Bulleted list', symbol: '•' }
	] as const);

	onMount(() => {
		let mounted = true;
		void Promise.all([import('@tiptap/core'), import('@tiptap/starter-kit')])
			.then(([{ Editor }, { default: StarterKit }]) => {
				if (!mounted) return;
				editor = new Editor({
					element: surface,
					extensions: [
						StarterKit.configure({
							heading: { levels: [2] },
							code: false,
							codeBlock: false,
							blockquote: false,
							horizontalRule: false,
							link: false,
							strike: false,
							underline: false
						})
					],
					content: html || {
						type: 'doc',
						content: text.split('\n').map((line) => ({
							type: 'paragraph',
							content: line ? [{ type: 'text', text: line }] : []
						}))
					},
					editable: !disabled,
					editorProps: {
						attributes: {
							role: 'textbox',
							'aria-multiline': 'true',
							'aria-labelledby': id,
							'aria-describedby': `${id}-help`
						}
					},
					onUpdate: ({ editor: current }) => {
						html = current.getHTML();
						// Transfer semantic lines, never pasted HTML, to profile ingestion.
						const lines: string[] = [];
						current.state.doc.descendants((node, _pos, parent) => {
							if (!node.isTextblock) return;
							const plain = node.textBetween(0, node.content.size, '', '\n');
							const prefix =
								parent?.type.name === 'listItem' && parent.firstChild === node ? '• ' : '';
							lines.push(prefix + plain);
							return false;
						});
						text = lines.join('\n');
					},
					onTransaction: ({ editor: current }) => {
						revision++;
						empty = current.isEmpty;
					}
				});
				empty = editor.isEmpty;
				const replaceFocus = document.activeElement?.id === `${id}-plain`;
				ready = true;
				if (replaceFocus) editor.commands.focus('end');
			})
			.catch(() => {
				// A plain-text field remains usable if the editor chunk cannot load.
			});
		return () => {
			mounted = false;
			editor?.destroy();
		};
	});

	$effect(() => {
		const editable = !disabled;
		if (ready) editor?.setEditable(editable, false);
	});

	function active(key: (typeof tools)[number]['key'], version: number) {
		void version;
		return editor?.isActive(key) ?? false;
	}

	function format(key: (typeof tools)[number]['key']) {
		if (!editor || disabled) return;
		const chain = editor.chain().focus();
		if (key === 'bold') chain.toggleBold().run();
		if (key === 'italic') chain.toggleItalic().run();
		if (key === 'heading') chain.toggleHeading({ level: 2 }).run();
		if (key === 'bulletList') chain.toggleBulletList().run();
	}
</script>

<div class="space-y-2">
	{#if ready}
		<span {id} class="block text-sm font-medium text-ink">{label}</span>
	{:else}
		<label {id} for={`${id}-plain`} class="block text-sm font-medium text-ink">{label}</label>
	{/if}
	<p id={`${id}-help`} class="text-sm text-ink-muted">
		{pt
			? 'Revise os títulos e as listas antes de importar. Apenas o texto é analisado.'
			: 'Review headings and lists before importing. Intro analyzes the text, not the visual formatting.'}
	</p>
	{#if !ready}
		<textarea
			id={`${id}-plain`}
			class="field-input plain py-3"
			bind:value={text}
			{placeholder}
			{disabled}
			aria-describedby={`${id}-help`}></textarea>
	{:else}
		<div class="format-actions" role="group" aria-label={pt ? 'Formatação do CV' : 'CV formatting'}>
			{#each tools as tool (tool.key)}
				<button
					type="button"
					class="btn-outline"
					aria-label={tool.label}
					title={tool.label}
					aria-pressed={active(tool.key, revision)}
					{disabled}
					onmousedown={(event) => event.preventDefault()}
					onclick={() => format(tool.key)}>{tool.symbol}</button
				>
			{/each}
		</div>
	{/if}
	<div
		class="paste-document"
		class:ready
		class:empty
		bind:this={surface}
		data-placeholder={placeholder}
	></div>
</div>

<style>
	.format-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.format-actions button {
		min-width: 44px;
	}
	.format-actions button[aria-pressed='true'] {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.paste-document:not(.ready) {
		display: none;
	}
	.paste-document,
	.plain {
		color: var(--ink);
	}
	.paste-document.ready {
		position: relative;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
		background: var(--canvas-muted);
	}
	.paste-document.ready.empty::before {
		content: attr(data-placeholder);
		position: absolute;
		inset-inline-start: clamp(0.8rem, 3vw, 1.75rem);
		inset-block-start: calc(clamp(0.8rem, 3vw, 1.75rem) + 0.35em);
		color: var(--ink-muted);
		pointer-events: none;
	}
	.paste-document:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.plain,
	.paste-document :global(.tiptap) {
		min-height: clamp(19rem, 49vh, 27rem);
	}
	.paste-document :global(.tiptap) {
		max-height: 58vh;
		padding: clamp(0.8rem, 3vw, 1.75rem);
		overflow: auto;
		overflow-wrap: anywhere;
		outline: 0;
		line-height: 1.55;
	}
	.paste-document :global(.tiptap h2) {
		font: 700 1.2rem/1.35 var(--intro-studio-serif);
		margin: 0.9rem 0 0.35rem;
	}
	.paste-document :global(.tiptap p) {
		margin: 0.35em 0;
	}
	.paste-document :global(.tiptap ul) {
		list-style: disc;
		padding-inline-start: 1.5rem;
	}
	.paste-document :global(.tiptap ol) {
		list-style: decimal;
		padding-inline-start: 1.5rem;
	}
</style>
