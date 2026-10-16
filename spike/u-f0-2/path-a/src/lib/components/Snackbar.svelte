<script lang="ts">
	let {
		message = $bindable(''),
		tone = $bindable<'ok' | 'error'>('ok'),
		actionLabel = '',
		onaction
	}: {
		message?: string;
		tone?: 'ok' | 'error';
		actionLabel?: string;
		onaction?: () => void;
	} = $props();

	const open = $derived(message.length > 0);

	function dismiss() {
		if (tone === 'error') return;
		message = '';
	}
</script>

<div
	class="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
	data-testid="snackbar-region"
>
	{#if open}
		<div
			class="flex min-h-12 max-w-md items-center gap-3 rounded-xs bg-inverse-surface px-4 py-2 text-inverse-on-surface shadow-lg"
			role={tone === 'error' ? 'alert' : 'status'}
			aria-live={tone === 'error' ? 'assertive' : 'polite'}
			data-testid="snackbar"
			data-tone={tone}
		>
			<p class="font-sans text-sm" data-testid="snackbar-message">{message}</p>
			{#if actionLabel}
				<button
					type="button"
					class="font-sans text-sm font-medium text-inverse-primary underline"
					data-testid="snackbar-action"
					onclick={() => onaction?.()}
				>
					{actionLabel}
				</button>
			{/if}
			{#if tone !== 'error'}
				<button
					type="button"
					class="font-sans text-sm underline"
					data-testid="snackbar-dismiss"
					onclick={dismiss}
				>
					Fechar
				</button>
			{/if}
		</div>
	{/if}
</div>
