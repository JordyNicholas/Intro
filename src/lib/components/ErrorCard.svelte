<script lang="ts">
	import ErrorGlyph from './ErrorGlyph.svelte';

	let {
		id = 'error-card',
		title,
		summary,
		steps = [],
		details = '',
		nextStepsLabel,
		retryLabel,
		retryDisabled = false,
		showDetailsLabel,
		hideDetailsLabel,
		copyDetailsLabel,
		copiedLabel,
		onRetry
	}: {
		id?: string;
		title: string;
		summary: string;
		steps?: string[];
		details?: string;
		nextStepsLabel: string;
		retryLabel?: string;
		retryDisabled?: boolean;
		showDetailsLabel: string;
		hideDetailsLabel: string;
		copyDetailsLabel: string;
		copiedLabel: string;
		onRetry?: () => void;
	} = $props();

	const detailsId = $derived(`${id}-details`);
	const titleId = $derived(`${id}-title`);
	const summaryId = $derived(`${id}-summary`);
	const visibleSteps = $derived(steps.slice(0, 3).filter((step) => step.trim().length > 0));
	let expanded = $state(false);
	let copied = $state(false);

	async function copyDetails() {
		const text = details;
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			return;
		} catch {
			/* fall through */
		}
		try {
			const area = document.createElement('textarea');
			area.value = text;
			area.setAttribute('readonly', '');
			area.style.position = 'fixed';
			area.style.opacity = '0';
			document.body.appendChild(area);
			area.select();
			document.execCommand('copy');
			area.remove();
			copied = true;
		} catch {
			copied = false;
		}
	}

	function toggleDetails() {
		expanded = !expanded;
		if (!expanded) copied = false;
	}
</script>

<div
	class="error-card"
	{id}
	tabindex="-1"
	data-tone="fail"
	role="group"
	aria-labelledby={titleId}
	aria-describedby={summaryId}
>
	<div class="error-card__header">
		<ErrorGlyph />
		<div class="error-card__body">
			<p class="error-card__title" id={titleId}>{title}</p>
			<p class="error-card__summary" id={summaryId} role="alert">{summary}</p>
		</div>
	</div>
	{#if visibleSteps.length}
		<p class="error-card__steps-label">{nextStepsLabel}</p>
		<ol class="error-card__steps">
			{#each visibleSteps as step, index (index)}
				<li>{step}</li>
			{/each}
		</ol>
	{/if}
	<div class="error-card__actions">
		{#if onRetry && retryLabel}
			<button type="button" class="btn-primary" onclick={onRetry} disabled={retryDisabled}>
				{retryLabel}
			</button>
		{/if}
		{#if details}
			<button
				type="button"
				class="btn-secondary"
				aria-expanded={expanded}
				aria-controls={detailsId}
				onclick={toggleDetails}
			>
				{expanded ? hideDetailsLabel : showDetailsLabel}
			</button>
		{/if}
	</div>
	{#if details}
		<div id={detailsId} class="error-card__details" hidden={!expanded}>
			<pre class="error-card__pre">{details}</pre>
			<button type="button" class="btn-outline text-xs" onclick={() => void copyDetails()}>
				{copied ? copiedLabel : copyDetailsLabel}
			</button>
		</div>
	{/if}
</div>
