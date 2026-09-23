<script lang="ts">
	import type { CvTemplate } from '$lib/domain/template';
	import TemplatePreview from './TemplatePreview.svelte';

	type Props = {
		templates: CvTemplate[];
		selectedId: string;
		onSelect: (id: string) => void;
		browseHref?: string;
		browseLabel?: string;
	};

	let {
		templates,
		selectedId,
		onSelect,
		browseHref,
		browseLabel = 'Browse templates'
	}: Props = $props();

	const selected = $derived(templates.find((t) => t.id === selectedId) ?? templates[0]);
</script>

<div class="space-y-4">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-start">
		{#if selected}
			<div class="shrink-0">
				<TemplatePreview template={selected} size="md" />
			</div>
		{/if}
		<div class="min-w-0 flex-1 space-y-2">
			<p class="text-sm font-medium text-ink">CV template</p>
			{#if selected}
				<p class="text-sm text-ink-muted leading-relaxed">{selected.description}</p>
				<p class="text-xs text-ink-muted">
					{selected.sections.length
						? selected.sections.join(' → ')
						: 'Empty — build order in Templates'}
					· {selected.density} · {selected.headingStyle} headings
				</p>
			{/if}
			<div class="flex flex-wrap gap-2 pt-1" role="listbox" aria-label="CV templates">
				{#each templates as tpl}
					<button
						type="button"
						role="option"
						aria-selected={selectedId === tpl.id}
						class="min-h-9 border px-3 text-sm transition-colors {selectedId === tpl.id
							? 'border-accent bg-accent text-canvas'
							: 'border-rule bg-transparent text-ink hover:border-accent'}"
						onclick={() => onSelect(tpl.id)}
					>
						{tpl.name}
					</button>
				{/each}
			</div>
			{#if browseHref}
				<p class="text-xs text-ink-muted">
					<a href={browseHref} class="text-accent">{browseLabel}</a> for sources and blank builder.
				</p>
			{/if}
		</div>
	</div>
</div>
