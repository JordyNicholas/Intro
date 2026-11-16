<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import RequirementStatusRow from '$lib/components/RequirementStatusRow.svelte';
</script>

<RequirementStatusRow requirement="Kubernetes" status="gap" lang="en">
	{#snippet action()}
		<Button>Add evidence</Button>
	{/snippet}
</RequirementStatusRow>
