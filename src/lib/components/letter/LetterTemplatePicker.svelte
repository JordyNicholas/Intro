<script lang="ts">
	import type { ApplicationLang } from '$lib/domain/application';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import { studioCopy } from '$lib/ux/studio-copy';

	type Props = {
		templates: LetterTemplate[];
		selectedId: string;
		onSelect: (id: string) => void;
		lang?: ApplicationLang;
	};

	let { templates, selectedId, onSelect, lang = 'en' }: Props = $props();

	const copy = $derived(studioCopy(lang));
	const selected = $derived(templates.find((t) => t.id === selectedId) ?? templates[0]);
</script>

<div class="space-y-2">
	<p class="text-sm font-medium text-ink">{copy.pickers.letterModel}</p>
	{#if selected}
		<p class="text-sm leading-relaxed text-ink-muted">{selected.description}</p>
		<p class="text-xs text-ink-muted">
			{selected.length} · {selected.slots.join(' → ')} · {selected.targetParagraphs.min}–
			{selected.targetParagraphs.max}
			{copy.pickers.paragraphs}
		</p>
	{/if}
	<div class="flex flex-wrap gap-2 pt-1" role="listbox" aria-label={copy.pickers.letterModels}>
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
