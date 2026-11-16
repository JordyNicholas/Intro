<script lang="ts">
	import StudioLangHost from './StudioLangHost.svelte';
	import NoticeRegion from '$lib/components/NoticeRegion.svelte';
</script>

<StudioLangHost>
	<main tabindex="-1">
		<h1 data-notice-focus>Studio</h1>
		<NoticeRegion />
	</main>
</StudioLangHost>
