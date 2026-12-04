<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		requirementCitations,
		requirementStatusCopy,
		requirementStatusLabel,
		type RequirementAction,
		type RequirementCitationInput,
		type RequirementLang,
		type RequirementStatus
	} from '$lib/ui/requirement-row';

	type Props = {
		requirement: string;
		status: RequirementStatus;
		citation?: RequirementCitationInput;
		action?: RequirementAction | null;
		lang?: RequirementLang;
		inkSignal?: boolean;
		review?: Snippet;
		inspection?: {
			label: string;
			active: boolean;
			controls: string;
			onOpen: (trigger: HTMLButtonElement) => void;
		} | null;
	};

	let {
		requirement,
		status,
		citation = null,
		action = null,
		lang = 'en',
		inkSignal = false,
		inspection = null,
		review
	}: Props = $props();

	const copy = $derived(requirementStatusCopy(lang));
	const fitLabels = $derived(
		lang === 'pt'
			? { covered: 'Com evidência', partial: 'Requer revisão', gap: 'Não encontrado no perfil' }
			: { covered: 'Supported', partial: 'Needs review', gap: 'Not found in profile' }
	);
	const statusLabel = $derived(requirementStatusLabel(status, inkSignal ? fitLabels : copy));
	const citations = $derived(requirementCitations(citation));
	const preview = $derived(inkSignal ? citations.slice(0, 1) : citations);
</script>

<li
	class="requirement-row"
	class:ink-signal-card={inkSignal}
	data-requirement={requirement}
	data-requirement-term={requirement}
	data-requirement-status={status}
	aria-label={copy.itemAria(requirement, statusLabel)}
>
	<div class="requirement-row__head">
		<p class="requirement-row__term">{requirement}</p>
		<span class="requirement-row__status" data-status={status}>
			{#if status === 'covered'}
				<svg class="requirement-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
					<path
						d="M5 12.5 9.5 17 19 7.5"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			{:else if status === 'partial'}
				<svg class="requirement-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
					<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6" />
					<path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
				</svg>
			{:else}
				<svg class="requirement-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
					<path
						d="M7 7l10 10M17 7 7 17"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linecap="round"
					/>
				</svg>
			{/if}
			<span class="requirement-row__status-text">{statusLabel}</span>
		</span>
	</div>
	{#if citations.length}
		<ul class="requirement-row__citations">
			{#each preview as item, i (`${item.quote}:${i}`)}
				<li>
					<q data-fit-quote>{item.quote}</q>
					{#if item.source}
						<span class="requirement-row__cite">{item.source}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	{#if inspection}
		<button
			type="button"
			class="requirement-row__inspect"
			aria-expanded={inspection.active}
			aria-controls={inspection.active ? inspection.controls : undefined}
			onclick={(event) => inspection?.onOpen(event.currentTarget)}
		>
			{inspection.label}
		</button>
	{/if}
	{#if action}
		{#if action.hint}
			<p class="requirement-row__hint">{action.hint}</p>
		{/if}
		<a
			class="requirement-row__action"
			href={resolve(action.href as '/app/profile' | `/app/profile?return=${string}`)}
			>{action.label}</a
		>
	{/if}
	{@render review?.()}
</li>

<style>
	.requirement-row {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
		max-width: 100%;
		padding: 0.75rem 1rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
		background: var(--canvas);
	}

	.requirement-row__head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		min-width: 0;
	}

	.requirement-row__term {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		font-weight: 600;
		color: var(--ink);
	}

	.requirement-row__status {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.1rem 0.5rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-full);
		font-family: var(--font-sans);
		font-size: var(--md-sys-typescale-label-small-size);
		font-weight: 500;
		color: var(--ink);
		background: var(--canvas);
	}

	.requirement-row__icon {
		width: 1em;
		height: 1em;
		flex: none;
	}

	.requirement-row__status[data-status='covered'] {
		border-color: var(--accent);
		color: var(--accent);
	}

	.requirement-row__status[data-status='partial'] {
		border-color: var(--intro-caution, var(--md-sys-color-tertiary));
		color: var(--intro-caution, var(--md-sys-color-tertiary));
	}

	.requirement-row__citations {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.requirement-row__citations q {
		display: block;
		min-width: 0;
		overflow-wrap: anywhere;
		word-break: break-word;
		font-style: normal;
		color: var(--ink);
	}

	.requirement-row__cite {
		display: block;
		font-size: var(--md-sys-typescale-label-small-size);
		color: var(--ink-muted);
	}

	.requirement-row__hint {
		margin: 0;
		font-size: var(--md-sys-typescale-body-small-size, 0.875rem);
		color: var(--ink-muted);
	}

	.requirement-row__action {
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}

	.ink-signal-card {
		background: var(--intro-rail);
		border-color: var(--intro-rail-line);
		--ink: var(--intro-rail-ink);
		--ink-muted: var(--intro-fit-card-muted);
		--accent: var(--intro-fit-card-link);
	}
	.ink-signal-card .requirement-row__head {
		display: grid;
		justify-content: stretch;
		align-items: start;
		justify-items: start;
	}
	.ink-signal-card .requirement-row__status {
		color: var(--intro-rail-ink);
		background: var(--intro-rail-active);
		border-color: transparent;
	}
	.ink-signal-card .requirement-row__status[data-status='covered'] {
		color: var(--intro-fit-proof-ink);
		background: var(--intro-fit-proof);
	}
	.ink-signal-card .requirement-row__status[data-status='partial'] {
		color: var(--intro-fit-review-ink);
		background: var(--intro-fit-review);
	}
	.requirement-row__inspect {
		justify-self: start;
		min-height: 44px;
		padding: 0 0.15rem;
		border: 0;
		color: var(--accent);
		background: transparent;
		text-decoration: underline;
		text-underline-offset: 0.15em;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.ink-signal-card :is(button, a):focus-visible {
		outline: 2px solid var(--intro-rail-focus);
		outline-offset: 2px;
	}
</style>
