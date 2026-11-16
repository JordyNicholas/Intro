<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { RequirementStatus } from '$lib/ux/requirement-status-copy';
	import { requirementStatusCopy } from '$lib/ux/requirement-status-copy';

	type Props = {
		requirement: string;
		status: RequirementStatus;
		quote?: string;
		lang?: 'en' | 'pt';
		action?: Snippet;
	};

	let { requirement, status, quote, lang = 'en', action }: Props = $props();

	const copy = $derived(requirementStatusCopy(lang));
	const label = $derived(copy.status[status]);
</script>

<div
	class="requirement-status-row"
	data-requirement-status-row
	data-status={status}
	aria-label="{requirement} — {label}"
>
	<p class="requirement-status-row__requirement m-0 text-sm font-medium text-ink">{requirement}</p>
	<p
		class="requirement-status-row__status m-0 flex items-center gap-2 text-sm"
		data-status={status}
	>
		<span class="requirement-status-row__icon" aria-hidden="true">
			{#if status === 'covered'}
				<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
					<circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.5" />
					<path
						d="M4.5 8.2 6.8 10.5 11.5 5.5"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			{:else if status === 'partial'}
				<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
					<circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.5" />
					<path d="M5 8h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
				</svg>
			{:else}
				<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
					<circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.5" />
					<path
						d="M5.5 5.5 10.5 10.5M10.5 5.5 5.5 10.5"
						stroke="currentColor"
						stroke-width="1.5"
						stroke-linecap="round"
					/>
				</svg>
			{/if}
		</span>
		<span class="requirement-status-row__label">{label}</span>
	</p>
	{#if quote}
		<blockquote class="requirement-status-row__quote m-0 text-sm text-ink-muted">
			<span class="sr-only">{copy.quoteLabel}: </span>
			“{quote}”
		</blockquote>
	{/if}
	{#if action}
		<div class="requirement-status-row__action">
			{@render action()}
		</div>
	{/if}
</div>

<style>
	.requirement-status-row {
		display: grid;
		gap: 0.35rem;
		padding: 0.5rem 0;
	}

	.requirement-status-row__status[data-status='covered'] {
		color: var(--ink);
	}

	.requirement-status-row__status[data-status='partial'] {
		color: var(--caution);
	}

	.requirement-status-row__status[data-status='gap'] {
		color: var(--caution);
	}

	.requirement-status-row__icon {
		display: inline-flex;
		flex-shrink: 0;
	}

	.requirement-status-row .sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		border: 0;
	}
</style>
