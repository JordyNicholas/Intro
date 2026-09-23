<script lang="ts">
	import type { LetterTemplate } from '$lib/domain/letter-template';

	type Props = {
		templates: LetterTemplate[];
		selectedId: string;
		onSelect: (id: string) => void;
	};

	let { templates, selectedId, onSelect }: Props = $props();

	const selected = $derived(templates.find((t) => t.id === selectedId) ?? templates[0]);
</script>

<div class="space-y-2">
	<p class="text-sm font-medium text-ink">Cover letter model</p>
	{#if selected}
		<p class="text-sm leading-relaxed text-ink-muted">{selected.description}</p>
		<p class="text-xs text-ink-muted">
			{selected.length} · {selected.slots.join(' → ')} · {selected.targetParagraphs.min}–
			{selected.targetParagraphs.max} paragraphs
		</p>
	{/if}
	<div class="flex flex-wrap gap-2 pt-1" role="listbox" aria-label="Cover letter models">
		{#each templates as tpl (tpl.id)}
			<button
				type="button"
				role="option"
				aria-selected={selectedId === tpl.id}
				class={selectedId === tpl.id ? 'chip-btn-active' : 'chip-btn'}
				onclick={() => onSelect(tpl.id)}
			>
				{tpl.name}
			</button>
		{/each}
	</div>
</div>
