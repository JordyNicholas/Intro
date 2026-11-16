<script lang="ts">
	import Button from './Button.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let {
		onclick,
		variant = 'filled',
		disabled = false,
		label = 'Next'
	}: {
		onclick?: HTMLButtonAttributes['onclick'];
		variant?: 'filled' | 'outlined' | 'text';
		disabled?: boolean;
		label?: string;
	} = $props();
</script>

<Button {variant} {disabled} {onclick}>{label}</Button>
