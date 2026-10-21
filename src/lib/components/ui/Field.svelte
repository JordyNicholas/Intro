<script lang="ts">
	import { Label } from 'bits-ui';

	let {
		id,
		label,
		hint,
		error,
		name,
		type = 'text',
		value = $bindable(''),
		placeholder,
		multiline = false,
		disabled = false,
		readonly = false,
		maxlength,
		class: className = '',
		oninput,
		onblur
	}: {
		id: string;
		label: string;
		hint?: string;
		error?: string | null;
		name?: string;
		type?: string;
		value?: string;
		placeholder?: string;
		multiline?: boolean;
		disabled?: boolean;
		readonly?: boolean;
		maxlength?: number;
		class?: string;
		oninput?: (event: Event) => void;
		onblur?: (event: FocusEvent) => void;
	} = $props();

	const hintId = $derived(`${id}-hint`);
	const errorId = $derived(`${id}-error`);
	const describedBy = $derived(
		[hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="m3-field" data-invalid={error ? 'true' : undefined}>
	<Label.Root class="m3-field__label" for={id}>{label}</Label.Root>
	{#if multiline}
		<textarea
			{id}
			{name}
			class="m3-field__control {className}"
			{placeholder}
			{disabled}
			{readonly}
			{maxlength}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={describedBy}
			bind:value
			{oninput}
			{onblur}></textarea>
	{:else}
		<input
			{id}
			{name}
			{type}
			class="m3-field__control {className}"
			{placeholder}
			{disabled}
			{readonly}
			{maxlength}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={describedBy}
			bind:value
			{oninput}
			{onblur}
		/>
	{/if}
	{#if hint}
		<p id={hintId} class="m3-field__hint">{hint}</p>
	{/if}
	{#if error}
		<p id={errorId} class="m3-field__error" role="alert">{error}</p>
	{/if}
</div>
