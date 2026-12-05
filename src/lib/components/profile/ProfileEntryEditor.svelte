<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import { onDestroy, tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { slide } from 'svelte/transition';
	import type { ProfileEntryDetail, ProfileEntryKind } from '$lib/domain/profile';
	import type { ApplicationLang } from '$lib/domain/application';
	import {
		entryKey,
		entryNotes,
		isWebLink,
		LANGUAGE_LEVELS,
		legacyLanguage,
		levelLabel,
		SKILL_LEVELS
	} from '$lib/profile/entry-details';
	import { prefersReducedMotion, standardFastEffects } from '$lib/ux/motion';
	import { WORKSPACE_MOTION_MS } from '$lib/ux/workspace-motion';

	let {
		kind,
		entries,
		details,
		lang,
		onchange,
		oninvalid,
		hideLegend = false
	}: {
		kind: ProfileEntryKind;
		entries: string[];
		details?: ProfileEntryDetail[];
		lang: ApplicationLang;
		onchange: (next: string[], metadata: ProfileEntryDetail[]) => void;
		hideLegend?: boolean;
		oninvalid?: (invalid: boolean) => void;
	} = $props();

	const id = $props.id();
	onDestroy(() => oninvalid?.(false));
	let serial = 0;
	let last: string | undefined;
	let addButton: HTMLButtonElement;
	let rows = $state<
		{ id: number; text: string; label: string; custom: boolean; original: string }[]
	>([]);
	const pt = $derived(lang === 'pt');
	const levels = $derived(kind === 'skills' ? SKILL_LEVELS : LANGUAGE_LEVELS);
	const copy = $derived(
		kind === 'skills'
			? {
					heading: pt ? 'Competências' : 'Skills',
					add: pt ? 'Adicionar competência' : 'Add skill',
					name: pt ? 'Competência' : 'Skill'
				}
			: kind === 'languages'
				? {
						heading: pt ? 'Idiomas' : 'Languages',
						add: pt ? 'Adicionar idioma' : 'Add language',
						name: pt ? 'Idioma' : 'Language'
					}
				: {
						heading: pt ? 'Links' : 'Links',
						add: pt ? 'Adicionar link' : 'Add link',
						name: pt ? 'Endereço (URL)' : 'URL'
					}
	);

	function matchesChoice(label: string) {
		return levels.some((option) => option === label);
	}

	$effect.pre(() => {
		const signature = JSON.stringify([entries, details ?? []]);
		if (last === signature) return;
		const notes = entryNotes(kind, details);
		rows = entries.map((original) => {
			const separate =
				kind === 'languages' && !notes.has(entryKey(kind, original))
					? legacyLanguage(original)
					: { text: original, label: notes.get(entryKey(kind, original)) ?? '' };
			return {
				id: ++serial,
				...separate,
				original,
				custom: kind !== 'links' && Boolean(separate.label) && !matchesChoice(separate.label)
			};
		});
		last = signature;
	});

	function invalidLink(row: (typeof rows)[number]) {
		return (
			kind === 'links' &&
			((row.text.trim() !== '' &&
				row.text.trim() !== row.original.trim() &&
				!isWebLink(row.text)) ||
				(!row.text.trim() && Boolean(row.label.trim())))
		);
	}

	function sync() {
		const next: string[] = [];
		const notes: ProfileEntryDetail[] = [];
		const seen = new SvelteSet<string>();
		const rejected = rows.some(invalidLink);
		oninvalid?.(rejected);
		for (const row of rows) {
			const invalid = invalidLink(row);
			const key = invalid ? row.original.trim() : row.text.trim();
			const label = row.label.trim();
			const identity = entryKey(kind, key);
			if (!key || seen.has(identity)) continue;
			seen.add(identity);
			next.push(key);
			if (label) notes.push({ key, label });
		}
		last = JSON.stringify([next, notes]);
		onchange(next, notes);
	}

	async function add() {
		const next = { id: ++serial, text: '', label: '', custom: false, original: '' };
		rows.push(next);
		await tick();
		document.getElementById(`${id}-${next.id}`)?.focus();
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

<fieldset class="entries">
	<legend class={hideLegend ? 'sr-only' : 'text-base font-semibold'}>{copy.heading}</legend>
	{#each rows as row, index (row.id)}
		<div
			class="entry"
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
			<label>
				<span>{copy.name}</span>
				<input
					id={`${id}-${row.id}`}
					class="field-input"
					inputmode={kind === 'links' ? 'url' : undefined}
					aria-invalid={invalidLink(row) || undefined}
					aria-describedby={invalidLink(row) ? `${id}-error-${row.id}` : undefined}
					value={row.text}
					oninput={(event) => {
						row.text = event.currentTarget.value;
						sync();
					}}
				/>
			</label>
			{#if kind === 'links'}
				<label>
					<span>{pt ? 'Título do link' : 'Link title'}</span>
					<input
						class="field-input"
						value={row.label}
						maxlength="100"
						oninput={(event) => {
							row.label = event.currentTarget.value;
							sync();
						}}
					/>
				</label>
			{:else}
				<label>
					<span>{pt ? 'Nível' : 'Level'}</span>
					<select
						class="field-input"
						value={row.custom ? 'custom' : row.label}
						onchange={(event) => {
							const value = event.currentTarget.value;
							row.custom = value === 'custom';
							row.label = row.custom ? '' : value;
							sync();
						}}
					>
						<option value="">{pt ? 'Não informado' : 'Not specified'}</option>
						{#each levels as level (level)}<option value={level}>{levelLabel(level, lang)}</option
							>{/each}
						<option value="custom">{pt ? 'Outro nível' : 'Other level'}</option>
					</select>
				</label>
			{/if}
			<button
				type="button"
				class="btn-outline remove action-danger"
				aria-label={pt ? `Remover item ${index + 1}` : `Remove item ${index + 1}`}
				onclick={() => remove(index)}><ActionIcon kind="remove" /></button
			>
			{#if row.custom}
				<label class="wide">
					<span>{pt ? 'Descreva o nível' : 'Describe the level'}</span>
					<input
						class="field-input"
						maxlength="60"
						value={row.label}
						oninput={(event) => {
							row.label = event.currentTarget.value;
							sync();
						}}
					/>
				</label>
			{/if}
			{#if invalidLink(row)}
				<p id={`${id}-error-${row.id}`} class="wide text-sm text-ink" role="status">
					{pt
						? 'Informe um endereço começando com https:// ou http://.'
						: 'Enter a web address starting with https:// or http://.'}
				</p>
			{/if}
		</div>
	{:else}
		<p class="text-sm text-ink-muted">{pt ? 'Nenhum item adicionado.' : 'No entries yet.'}</p>
	{/each}
	<button type="button" class="btn-outline action-add" bind:this={addButton} onclick={add}
		><ActionIcon kind="add" />{copy.add}</button
	>
</fieldset>

<style>
	.entries {
		min-width: 0;
		display: grid;
		gap: 0.65rem;
	}
	legend {
		margin-block-end: 0.45rem;
	}
	.entry {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 0.9fr) auto;
		align-items: end;
		gap: 0.5rem;
		border-bottom: 1px solid var(--rule);
		padding-block-end: 0.7rem;
	}
	.entries > button {
		justify-self: start;
	}
	label {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
		font-size: 0.875rem;
	}
	.remove {
		min-width: 44px;
		min-height: 44px;
		padding-inline: 0.5rem;
	}
	.wide {
		grid-column: 1 / -1;
	}
	@media (max-width: 440px) {
		.entry {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.entry label:nth-child(2) {
			grid-row: 2;
		}
		.remove {
			grid-column: 2;
			grid-row: 1;
		}
	}
</style>
