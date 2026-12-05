<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import RequirementStatusRow from '$lib/components/RequirementStatusRow.svelte';
	import {
		claimKey,
		documentWarnings,
		generationCopy,
		normalizeStatusCode,
		renderSectionHtml,
		stageDisplayState,
		stageStateMessage,
		statusMessage,
		statusTone,
		unsupportedWithoutSpan,
		warningMessage,
		warningsForSection,
		type GenerationLang,
		type GenerationScope,
		type GenerationViewModel
	} from '$lib/ui/generation-view';

	type Props = {
		view: GenerationViewModel;
		lang?: GenerationLang;
		scope?: GenerationScope;
		onCancel?: () => void;
	};

	let { view, lang = 'en', scope = 'cv', onCancel }: Props = $props();

	const copy = $derived(generationCopy(lang));
	const code = $derived(normalizeStatusCode(view.status.code));
	const running = $derived(Boolean(view.running));
	const runningStep = $derived(view.runningStep ?? 'tailor_cv');
	const showStatus = $derived(code !== 'ok');
	const topWarnings = $derived(documentWarnings(view.status.warnings));
</script>

<section
	class="generation-view space-y-4"
	data-generation-view
	data-source={view.status.source}
	data-code={code}
	aria-label={copy.stage[runningStep]}
>
	{#if view.status.source === 'fallback' && code !== 'aborted'}
		<p class="status-note" data-tone="caution" role="status" data-generation="fallback">
			<span class="status-note__label">{copy.noticeLabel}</span>
			{copy.fallback}
		</p>
	{/if}

	{#if showStatus}
		<p
			class="status-note"
			data-tone={statusTone(code)}
			role={statusTone(code) === 'fail' ? 'alert' : 'status'}
			data-generation="status"
		>
			<span class="status-note__label">{copy.statusLabel}</span>
			{statusMessage(view.status.code, lang)}
		</p>
	{/if}

	{#each topWarnings as warning, index (`${warning.kind}-${index}`)}
		<p class="status-note" data-tone="caution" role="status" data-generation-warning={warning.kind}>
			{warningMessage(warning.kind, lang)}
		</p>
	{/each}

	{#if view.status.coverage?.length}
		<section class="space-y-2" data-requirement-status-list>
			<h3 class="font-display text-lg font-semibold text-ink">{copy.coverageHeading}</h3>
			<ul class="m-0 list-none space-y-1 p-0">
				{#each view.status.coverage as item (item.requirement)}
					<RequirementStatusRow
						requirement={item.requirement}
						status={item.status}
						citation={item.quote}
						{lang}
					/>
				{/each}
			</ul>
		</section>
	{/if}

	{#if running || view.stages.length}
		<ol class="generation-stages space-y-2" data-generation="stages">
			{#if running}
				<li
					class="flex flex-wrap items-baseline gap-2 text-sm"
					data-stage={runningStep}
					data-stage-state="running"
					aria-current="step"
				>
					<span class="font-medium text-ink">{copy.stage[runningStep]}</span>
					<span class="text-ink-muted">{copy.stageState.running}</span>
				</li>
			{/if}
			{#each view.stages as stage, index (`${stage.step}-${index}`)}
				{@const displayState = stageDisplayState(stage)}
				<li
					class="flex flex-wrap items-baseline gap-2 text-sm"
					data-stage={stage.step}
					data-stage-state={displayState}
					data-tone={displayState === 'cancelled' ? 'neutral' : undefined}
				>
					<span class="font-medium text-ink">{copy.stage[stage.step]}</span>
					<span class="text-ink-muted">{stageStateMessage(stage, lang)}</span>
				</li>
			{/each}
		</ol>
		{#if running && onCancel}
			<div data-generation="cancel">
				<Button variant="outlined" class="action-cancel" onclick={onCancel}
					><ActionIcon kind="cancel" />{copy.cancel}</Button
				>
			</div>
		{/if}
	{/if}

	{#each view.sections as section, sectionIndex (section.id)}
		<article class="space-y-2" data-generation-section={section.id}>
			<h3 class="font-display text-lg font-semibold text-ink">{section.title}</h3>
			{#each warningsForSection(view.status.warnings, section.id) as warning, index (`${section.id}-${warning.kind}-${index}`)}
				<p
					class="status-note"
					data-tone="caution"
					role="status"
					data-generation-warning={warning.kind}
				>
					{warningMessage(warning.kind, lang)}
				</p>
			{/each}
			<div class="generation-view__md text-sm leading-relaxed text-ink">
				<!-- eslint-disable-next-line svelte/no-at-html-tags — renderSectionHtml escapes text -->
				{@html renderSectionHtml(section, lang, scope, sectionIndex)}
			</div>
			{#if unsupportedWithoutSpan(section.claims).length}
				<div class="space-y-1" data-generation="unsupported-list">
					<h4 class="text-sm font-medium text-ink">{copy.unsupportedList}</h4>
					<ul class="list-disc space-y-1 pl-5 text-sm text-ink-muted">
						{#each unsupportedWithoutSpan(section.claims) as claim, index (claimKey(claim, index, sectionIndex, scope))}
							<li>{claim.text}</li>
						{/each}
					</ul>
				</div>
			{/if}
		</article>
	{/each}
</section>

<style>
	.generation-view :global(.generation-claim) {
		background: var(--caution-wash);
		color: var(--ink);
		border-bottom: 2px solid var(--caution);
		padding: 0 0.1em;
	}

	.generation-view :global(.generation-claim:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.generation-view :global(.sr-only) {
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
