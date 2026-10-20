<script lang="ts">
	import Dialog from './Dialog.svelte';

	let { onConfirm }: { onConfirm: () => void } = $props();
	let open = $state(false);
	let restoreEl = $state<HTMLButtonElement | null>(null);
</script>

<button type="button" bind:this={restoreEl} onclick={() => (open = true)}>Open leave</button>
<Dialog
	bind:open
	{restoreEl}
	title="This application draft is not finished."
	description="Continue and leave this progress behind?"
	confirmLabel="Continue"
	cancelLabel="Cancel"
	{onConfirm}
/>
