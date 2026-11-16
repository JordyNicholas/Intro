<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import NoticeCard from './NoticeCard.svelte';
	import { getNotices, subscribeNotices, type NoticeItem } from '$lib/ux/notice';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	let { previewItems }: { previewItems?: NoticeItem[] } = $props();

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	let storeItems = $state<NoticeItem[]>([]);

	onMount(() => {
		if (previewItems !== undefined) return;
		storeItems = getNotices();
		return subscribeNotices(() => {
			storeItems = getNotices();
		});
	});

	const items = $derived(previewItems ?? storeItems);
</script>

{#if items.length}
	<div class="notice-region" aria-live="polite" aria-relevant="additions">
		{#each items as item (item.id)}
			<NoticeCard {item} {copy} preview={previewItems !== undefined} />
		{/each}
	</div>
{/if}
