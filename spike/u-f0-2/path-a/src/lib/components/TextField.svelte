<script lang="ts">
	let {
		id,
		label,
		value = $bindable(''),
		error = '',
		supporting = '',
		required = false
	}: {
		id: string;
		label: string;
		value?: string;
		error?: string;
		supporting?: string;
		required?: boolean;
	} = $props();

	const describedBy = $derived(error ? `${id}-error` : supporting ? `${id}-support` : undefined);
</script>

<div class="flex w-full max-w-md flex-col gap-1">
	<label class="font-sans text-xs font-medium text-on-surface-variant" for={id}>{label}</label>
	<input
		{id}
		class="min-h-14 w-full rounded-xs border border-outline bg-surface-container-highest px-4 font-sans text-base text-on-surface outline-none focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
		bind:value
		{required}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={describedBy}
		data-testid="textfield-input"
	/>
	{#if error}
		<p id="{id}-error" class="font-sans text-xs text-error" role="alert" data-testid="textfield-error">
			{error}
		</p>
	{:else if supporting}
		<p id="{id}-support" class="font-sans text-xs text-on-surface-variant" data-testid="textfield-support">
			{supporting}
		</p>
	{/if}
</div>
