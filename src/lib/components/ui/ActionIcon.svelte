<script lang="ts">
	let {
		kind
	}: {
		kind: 'add' | 'upload' | 'remove' | 'discard' | 'warning' | 'cancel';
	} = $props();
</script>

<svg
	class="action-icon"
	width="16"
	height="16"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	{#if kind === 'add'}
		<path d="M12 5v14M5 12h14" />
	{:else if kind === 'upload'}
		<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4" />
	{:else if kind === 'remove'}
		<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
	{:else if kind === 'discard' || kind === 'warning'}
		<path
			d="m10.3 5-7.7 13.1A1.2 1.2 0 0 0 3.6 20h16.8a1.2 1.2 0 0 0 1-1.9L13.7 5a2 2 0 0 0-3.4 0ZM12 9v4.5m0 3h.01"
		/>
	{:else}
		<path d="m6 6 12 12M18 6 6 18" />
	{/if}
</svg>
