<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { prefersReducedMotion, standardFastEffects } from '$lib/ux/motion';
	import { WORKSPACE_MOTION_MS } from '$lib/ux/workspace-motion';
	import type { ApplicationLang } from '$lib/domain/application';

	let {
		bullets,
		lang,
		onchange
	}: { bullets: string[]; lang: ApplicationLang; onchange: (next: string[]) => void } = $props();
	const id = $props.id();
	let serial = 0;
	let rows = $state<{ id: number; text: string }[]>([]);
	const pt = $derived(lang === 'pt');
	let addButton: HTMLButtonElement;
	let emitted: string[] | undefined;

	$effect.pre(() => {
		const current = [...bullets];
		if (
			!emitted ||
			current.length !== emitted.length ||
			current.some((value, i) => value !== emitted?.[i])
		) {
			rows = current.map((text) => ({ id: ++serial, text }));
			emitted = current;
		}
	});

	function sync() {
		emitted = rows.map(({ text }) => text.trim()).filter(Boolean);
		onchange(emitted);
	}

	async function add(after = rows.length - 1) {
		const row = { id: ++serial, text: '' };
		rows.splice(after + 1, 0, row);
		await tick();
		document.getElementById(`${id}-${row.id}`)?.focus();
	}

	async function remove(index: number) {
		rows.splice(index, 1);
		sync();
		await tick();
		const next = rows[index] ?? rows[index - 1];
		if (next) document.getElementById(`${id}-${next.id}`)?.focus();
		else addButton?.focus();
	}
</script>

<fieldset class="space-y-2">
	<legend class="text-sm font-semibold text-ink">{pt ? 'Realizações' : 'Accomplishments'}</legend>
	<ul class="bullet-list">
		{#each rows as row, index (row.id)}
			<li
				transition:slide={{
					duration: prefersReducedMotion() ? 0 : WORKSPACE_MOTION_MS,
					easing: standardFastEffects
				}}
				onoutrostart={(event) => {
					(event.currentTarget as HTMLElement).inert = true;
				}}
				onintrostart={(event) => {
					(event.currentTarget as HTMLElement).inert = false;
				}}
			>
				<textarea
					id={`${id}-${row.id}`}
					class="field-input"
					rows="2"
					aria-label={pt ? `Realização ${index + 1}` : `Accomplishment ${index + 1}`}
					value={row.text}
					oninput={(event) => {
						row.text = event.currentTarget.value;
						sync();
					}}
					onkeydown={(event) => {
						if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
						event.preventDefault();
						void add(index);
					}}></textarea>
				<button
					type="button"
					class="btn-outline action-danger"
					aria-label={pt ? `Remover realização ${index + 1}` : `Remove accomplishment ${index + 1}`}
					onclick={() => remove(index)}><ActionIcon kind="remove" /></button
				>
			</li>
		{/each}
	</ul>
	<button type="button" class="btn-outline action-add" bind:this={addButton} onclick={() => add()}
		><ActionIcon kind="add" />{pt ? 'Adicionar realização' : 'Add accomplishment'}</button
	>
</fieldset>

<style>
	.bullet-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: 0.5rem;
		padding-block: 0.25rem;
	}
	li::before {
		content: '•';
		padding-block-start: 0.6rem;
		color: var(--accent);
	}
	li button {
		min-width: 44px;
		padding-inline: 0.5rem;
	}
	li textarea {
		resize: vertical;
	}
</style>
