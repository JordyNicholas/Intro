<script lang="ts">
	import type { Snippet } from 'svelte';
	import StudioLangHost from './StudioLangHost.svelte';
	import StudioLangToggle from '$lib/components/studio/StudioLangToggle.svelte';
	import NoticeRegion from '$lib/components/NoticeRegion.svelte';
	import type { ApplicationLang } from '$lib/domain/application';

	let {
		children,
		lang = 'en'
	}: {
		children?: Snippet;
		lang?: ApplicationLang;
	} = $props();
</script>

<StudioLangHost {lang}>
	<StudioLangToggle />
	<NoticeRegion />
	{@render children?.()}
</StudioLangHost>
