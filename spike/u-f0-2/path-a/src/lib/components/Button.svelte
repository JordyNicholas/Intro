<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let {
		children,
		type = 'button',
		class: className = '',
		...rest
	}: HTMLButtonAttributes & { children: import('svelte').Snippet } = $props();
</script>

<button type={type} class="btn-m3-filled {className}" {...rest}>
	{@render children()}
</button>
