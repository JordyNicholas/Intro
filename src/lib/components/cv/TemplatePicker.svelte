<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CvTemplate } from '$lib/domain/template';
	import TemplatePreview from './TemplatePreview.svelte';
	import SampleCvDialog from './SampleCvDialog.svelte';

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
	let sampleOpen = $state(false);
</script>

<div class="space-y-4">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-start">
		{#if selected}
			<div class="shrink-0 space-y-1">
				<TemplatePreview template={selected} size="md" onOpenSample={() => (sampleOpen = true)} />
				<p class="text-xs text-ink-muted">Click preview for a John Doe sample.</p>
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
			{#if browseHref}
				<p class="text-xs text-ink-muted">
					<a
						href={resolve(
							browseHref as '/app/templates' | '/app/templates?return=/app/applications/new'
						)}
						class="text-accent">{browseLabel}</a
					>
					for sources and blank builder.
				</p>
			{/if}
		</div>
	</div>
</div>

{#if selected}
	<SampleCvDialog template={selected} open={sampleOpen} onClose={() => (sampleOpen = false)} />
{/if}
