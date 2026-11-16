<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import ErrorGlyph from './ErrorGlyph.svelte';
	import { dismissNotice, getNotices, subscribeNotices, type NoticeItem } from '$lib/ux/notice';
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

	function onDismiss(id: number) {
		if (previewItems !== undefined) return;
		dismissNotice(id);
	}
</script>

{#if items.length}
	<div class="notice-region" aria-live="polite" aria-relevant="additions">
		{#each items as item (item.id)}
			<div class="notice" data-tone={item.tone} role={item.tone === 'fail' ? 'alert' : 'status'}>
				{#if item.tone === 'fail'}
					<ErrorGlyph />
				{/if}
				<div class="notice__body">
					<span class="notice__label">{item.label}</span>
					<p class="notice__message">{item.message}</p>
				</div>
				<button type="button" class="notice__dismiss" onclick={() => onDismiss(item.id)}>
					{copy.dismiss}
				</button>
			</div>
		{/each}
	</div>
{/if}
