<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { Editor } from '@tiptap/core';
	import StarterKit from '@tiptap/starter-kit';

	type Props = {
		html: string;
		onChange?: (html: string) => void;
	};

	let { html, onChange }: Props = $props();
	let element: HTMLDivElement | undefined = $state();
	let editor: Editor | null = null;

	onMount(() => {
		if (!element) return;
		editor = new Editor({
			element,
			extensions: [StarterKit],
			content: html || '<p></p>',
			editorProps: {
				attributes: {
					class: 'letter-editor min-h-80 outline-none px-1 py-1'
				}
			},
			onUpdate: ({ editor: ed }) => {
				onChange?.(ed.getHTML());
			}
		});
	});

	$effect(() => {
		if (editor && html !== editor.getHTML()) {
			editor.commands.setContent(html || '<p></p>', { emitUpdate: false });
		}
	});

	onDestroy(() => {
		editor?.destroy();
	});
</script>

<div class="rounded-md border border-rule bg-surface px-4 py-3" bind:this={element}></div>

<style>
	:global(.letter-editor p) {
		margin: 0 0 0.85em;
		line-height: 1.5;
	}
	:global(.letter-editor:focus) {
		outline: none;
	}
</style>
