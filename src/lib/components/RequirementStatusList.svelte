<script lang="ts">
	import type { Snippet } from 'svelte';
	import RequirementStatusRow from '$lib/components/RequirementStatusRow.svelte';
	import type { RequirementCoverage } from '$lib/job/requirement-coverage';
	import { requirementStatusCopy } from '$lib/ux/requirement-status-copy';

	type Props = {
		items: readonly RequirementCoverage[];
		lang?: 'en' | 'pt';
		heading?: string;
		itemAction?: Snippet<[RequirementCoverage]>;
	};

	let { items, lang = 'en', heading, itemAction }: Props = $props();

	const copy = $derived(requirementStatusCopy(lang));
	const title = $derived(heading ?? copy.listHeading);
</script>

{#if items.length}
	<section class="requirement-status-list space-y-2" data-requirement-status-list>
		<h3 class="font-display text-lg font-semibold text-ink">{title}</h3>
		<ul class="m-0 list-none space-y-1 p-0">
			{#each items as item (item.requirement)}
				<li>
					{#if itemAction}
						<RequirementStatusRow
							requirement={item.requirement}
							status={item.status}
							quote={item.quote}
							{lang}
						>
							{#snippet action()}
								{@render itemAction(item)}
							{/snippet}
						</RequirementStatusRow>
					{:else}
						<RequirementStatusRow
							requirement={item.requirement}
							status={item.status}
							quote={item.quote}
							{lang}
						/>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
