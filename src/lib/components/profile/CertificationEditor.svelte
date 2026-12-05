<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import { tick } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { cryptoRandomId, type Certification, type CertificationItem } from '$lib/domain/profile';
	import DatePicker from '$lib/components/ui/DatePicker.svelte';

	let {
		headingId,
		certifications,
		lang,
		onchange
	}: {
		headingId: string;
		certifications: Certification[];
		lang: ApplicationLang;
		onchange: (next: Certification[]) => void;
	} = $props();

	const pt = $derived(lang === 'pt');
	let rows = $state<CertificationItem[]>([]);
	let last: string | undefined;
	let addButton: HTMLButtonElement;
	const id = $props.id();

	$effect.pre(() => {
		const incoming = [...certifications];
		const signature = JSON.stringify(incoming);
		if (last === signature) return;
		rows = incoming.map((cert) =>
			typeof cert === 'string' ? { id: cryptoRandomId(), name: cert } : { ...cert }
		);
		last = signature;
	});

	function sync() {
		// Keep a partially edited card on screen, but save only named credentials.
		const next = rows
			.filter((row) => row.name.trim())
			.map((row) => ({
				id: row.id,
				name: row.name.trim(),
				issuer: row.issuer?.trim() || undefined,
				issued: row.issued || undefined,
				expires: row.expires || undefined
			}));
		last = JSON.stringify(next);
		onchange(next);
	}

	async function add() {
		const key = cryptoRandomId();
		rows.push({ id: key, name: '' });
		await tick();
		document.getElementById(`${id}-${key}`)?.focus();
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

<div class="space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 id={headingId} class="font-display text-xl font-semibold">
			{pt ? 'Certificações' : 'Certifications'}
		</h2>
		<button type="button" class="btn-outline action-add" bind:this={addButton} onclick={add}
			><ActionIcon kind="add" />{pt ? 'Adicionar certificação' : 'Add certification'}</button
		>
	</div>
	<p class="text-sm text-ink-muted">
		{pt
			? 'Informe o nome. A organização e as datas são opcionais.'
			: 'Enter the name. Issuer and dates are optional.'}
	</p>
	{#each rows as row, i (row.id)}
		<fieldset class="credential space-y-3">
			<legend class="sr-only">{pt ? `Certificação ${i + 1}` : `Certification ${i + 1}`}</legend>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">{pt ? 'Nome da certificação' : 'Certification name'}</span
				>
				<input
					class="field-input"
					id={`${id}-${row.id}`}
					value={row.name}
					oninput={(event) => {
						row.name = event.currentTarget.value;
						sync();
					}}
				/>
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium"
					>{pt ? 'Organização emissora' : 'Issuing organization'}</span
				>
				<input
					class="field-input"
					value={row.issuer ?? ''}
					oninput={(event) => {
						row.issuer = event.currentTarget.value;
						sync();
					}}
				/>
			</label>
			<div class="grid grid-cols-2 gap-3">
				<DatePicker
					label={pt ? 'Emissão' : 'Issue date'}
					{lang}
					bind:value={row.issued}
					onchange={sync}
				/>
				<DatePicker
					label={pt ? 'Validade' : 'Expiration date'}
					{lang}
					bind:value={row.expires}
					onchange={sync}
				/>
			</div>
			<button
				type="button"
				class="btn-outline action-danger"
				aria-label={pt ? `Remover certificação ${i + 1}` : `Remove certification ${i + 1}`}
				onclick={() => remove(i)}><ActionIcon kind="remove" />{pt ? 'Remover' : 'Remove'}</button
			>
		</fieldset>
	{:else}
		<p class="text-sm text-ink-muted">{pt ? 'Nenhuma certificação.' : 'No certifications yet.'}</p>
	{/each}
</div>

<style>
	.credential {
		min-inline-size: 0;
		padding: 0.75rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
	}
</style>
