<script lang="ts">
	import Button from './Button.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let { onclick }: { onclick?: HTMLButtonAttributes['onclick'] } = $props();
</script>

<Button variant="filled" {onclick}>Next</Button>
