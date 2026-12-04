<script lang="ts">
	import { tick } from 'svelte';
	import type { ApplicationLang, FitReviewDecision } from '$lib/domain/application';
	import type { ReviewedRow } from '$lib/fit/review';

	let {
		row,
		lang,
		save
	}: {
		row: ReviewedRow;
		lang: ApplicationLang;
		save: (disposition: FitReviewDecision['disposition'] | '', note?: string) => void;
	} = $props();

	const c = $derived(
		lang === 'pt'
			? {
					label: 'Conclusão da revisão',
					pending: 'Pendente',
					supported: 'Confirmar evidência',
					partial: 'Confirmar evidência parcial',
					gap: 'Reconhecer que falta evidência',
					note: 'Qual parte não está comprovada?',
					confirm: 'Confirmar conclusão',
					saved: 'Revisado',
					change: 'Reabrir'
				}
			: {
					label: 'Review decision',
					pending: 'Pending',
					supported: 'Confirm support',
					partial: 'Confirm partial support',
					gap: 'Acknowledge evidence gap',
					note: 'What part is not supported?',
					confirm: 'Confirm decision',
					saved: 'Reviewed',
					change: 'Reopen'
				}
	);

	let choice = $state<FitReviewDecision['disposition'] | ''>('');
	let note = $state('');
	let select = $state<HTMLSelectElement>();
	let reopen = $state<HTMLButtonElement>();

	async function reset(next: 'reopen' | 'select') {
		choice = '';
		note = '';
		await tick();
		(next === 'reopen' ? reopen : select)?.focus();
	}
</script>

<div class="review-row" data-fit-decision={row.decision?.disposition ?? 'pending'}>
	{#if row.decision}
		<span>
			<strong>{c.saved}:</strong>
			{c[row.decision.disposition]}
			{#if row.decision.note}<span class="review-note">{row.decision.note}</span>{/if}
		</span>
		<button
			type="button"
			bind:this={reopen}
			onclick={() => {
				save('');
				void reset('select');
			}}>{c.change}</button
		>
	{:else}
		<label>
			<span>{c.label}</span>
			<select aria-label={`${c.label}: ${row.item.term}`} bind:value={choice} bind:this={select}>
				<option value="">{c.pending}</option>
				{#if row.item.status === 'evidenced'}<option value="supported">{c.supported}</option>{/if}
				{#if row.item.evidence.length}<option value="partial">{c.partial}</option>{/if}
				<option value="gap">{c.gap}</option>
			</select>
		</label>
		{#if choice === 'partial'}
			<label>
				<span>{c.note}</span>
				<input maxlength="500" bind:value={note} />
			</label>
		{/if}
		<button
			type="button"
			disabled={!choice || (choice === 'partial' && !note.trim())}
			onclick={() => {
				save(choice, note);
				void reset('reopen');
			}}>{c.confirm}</button
		>
	{/if}
</div>

<style>
	.review-row {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.5rem;
		padding-top: 0.6rem;
		border-top: 1px solid var(--intro-rail-line);
		font-size: 0.875rem;
		color: var(--intro-rail-ink);
		overflow-wrap: anywhere;
	}
	label {
		display: grid;
		gap: 0.25rem;
		max-width: 100%;
		min-width: 0;
		color: var(--intro-rail-ink);
	}
	.review-note {
		display: block;
	}
	select,
	input,
	button {
		min-height: 44px;
		min-width: 0;
		max-width: 100%;
		border: 1px solid var(--intro-rail-line);
		border-radius: var(--md-sys-shape-corner-small);
		background: var(--intro-rail-active);
		color: var(--intro-rail-ink);
		padding: 0.375rem 0.5rem;
		font: inherit;
	}
	button:disabled {
		opacity: 0.6;
	}
	select:focus-visible,
	input:focus-visible,
	button:focus-visible {
		outline-color: var(--intro-rail-focus);
	}
</style>
