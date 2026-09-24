<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { dismissNotice, getNotices, subscribeNotices, type NoticeItem } from '$lib/ux/notice';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	let items = $state<NoticeItem[]>([]);

	onMount(() => {
		items = getNotices();
		return subscribeNotices(() => {
			items = getNotices();
		});
	});
</script>

{#if items.length}
	<div class="notice-region" aria-live="polite" aria-relevant="additions">
		{#each items as item (item.id)}
			<div class="notice" data-tone={item.tone} role={item.tone === 'fail' ? 'alert' : 'status'}>
				<div class="notice__body">
					<span class="notice__label">{item.label}</span>
					<p class="notice__message">{item.message}</p>
				</div>
				<button type="button" class="notice__dismiss" onclick={() => dismissNotice(item.id)}>
					{copy.dismiss}
				</button>
			</div>
		{/each}
	</div>
{/if}
