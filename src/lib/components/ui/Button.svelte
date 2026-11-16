<script lang="ts">
	import { Button as BitsButton } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Variant = 'filled' | 'outlined' | 'text';

	let {
		variant = 'filled',
		type = 'button',
		disabled = false,
		ariaDisabled = false,
		onclick,
		class: className = '',
		buttonEl = $bindable(null),
		children
	}: {
		variant?: Variant;
		type?: HTMLButtonAttributes['type'];
		disabled?: boolean;
		ariaDisabled?: boolean;
		onclick?: HTMLButtonAttributes['onclick'];
		class?: string;
		buttonEl?: HTMLButtonElement | null;
		children: Snippet;
	} = $props();

	const variantClass = $derived(
		variant === 'filled' ? 'btn-primary' : variant === 'outlined' ? 'btn-outline' : 'btn-secondary'
	);
</script>

<BitsButton.Root
	{type}
	{disabled}
	aria-disabled={ariaDisabled ? 'true' : undefined}
	{onclick}
	class="m3-btn m3-btn--{variant} m3-state-layer {variantClass} overflow-hidden rounded-full {className}"
	bind:ref={buttonEl}
>
	{@render children()}
</BitsButton.Root>
