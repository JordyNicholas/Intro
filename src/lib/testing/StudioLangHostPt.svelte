<script lang="ts">
	import type { Snippet } from 'svelte';
	import StudioLangHost from './StudioLangHost.svelte';

	let { children }: { children: Snippet } = $props();
</script>

<StudioLangHost lang="pt">
	{@render children()}
</StudioLangHost>
