<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import { onDestroy, untrack } from 'svelte';
	import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import {
		JOBSPEC_EXCERPT_CHARS,
		JOBSPEC_KEYWORD_MAX,
		JOBSPEC_MUST_HAVE_MAX,
		deriveApplicationJobSpec,
		isJobSpecStale,
		normalizeExcerpt,
		normalizeKeywords,
		normalizeMustHave,
		resolveApplicationJobSpec,
		shouldPersistResolvedJobSpec
	} from '$lib/job/application-job-spec';
	import { debounce } from '$lib/ux/debounce';
	import {
		JOBSPEC_EXCERPT_SAVE_MS,
		JOBSPEC_UPDATED_NOTICE_MS,
		addChip,
		chipError,
		clipExcerptInput,
		jobspecCopy,
		startUpdatedNoticeTimer,
		type JobSpecLang
	} from '$lib/ui/jobspec-view';
	import type { PausableTimer } from '$lib/ux/pausable-timer';
	import { createHoverFocusGate } from '$lib/ux/hover-focus-gate';

	type Props = {
		applicationId: string;
		job: JobTarget;
		jobSpec?: ApplicationJobSpec | null;
		lang?: JobSpecLang;
		updatedNoticeMs?: number;
		onSave?: (spec: ApplicationJobSpec, applicationId: string) => void;
	};

	let {
		applicationId,
		job,
		jobSpec = null,
		lang = 'en',
		updatedNoticeMs = JOBSPEC_UPDATED_NOTICE_MS,
		onSave
	}: Props = $props();
	const boundApplicationId = untrack(() => applicationId);

	const copy = $derived(jobspecCopy(lang));
	const initial = untrack(() => resolveApplicationJobSpec(job, jobSpec).spec);
	let draft = $state<ApplicationJobSpec>(initial);
	let excerptDraft = $state(initial.excerpt);
	let keywordDraft = $state('');
	let mustHaveDraft = $state('');
	let keywordError = $state<string | null>(null);
	let mustHaveError = $state<string | null>(null);
	let confirmOpen = $state(false);
	let lastSilentHash = $state<string | null>(null);
	let updatedNotice = $state(false);
	let noticeTimer: PausableTimer | null = null;
	let noticeInteractionPaused = $state(false);
	const noticeGate = createHoverFocusGate((paused) => {
		noticeInteractionPaused = paused;
		if (paused) noticeTimer?.pause();
		else noticeTimer?.resume();
	});

	const stale = $derived(isJobSpecStale(draft, job.rawText));
	const keywordsAtLimit = $derived(draft.keywords.length >= JOBSPEC_KEYWORD_MAX);
	const mustHaveAtLimit = $derived(draft.mustHave.length >= JOBSPEC_MUST_HAVE_MAX);
	const keywordMessage = $derived(
		keywordError ?? (keywordsAtLimit ? copy.atLimit(JOBSPEC_KEYWORD_MAX) : null)
	);
	const mustHaveMessage = $derived(
		mustHaveError ?? (mustHaveAtLimit ? copy.atLimit(JOBSPEC_MUST_HAVE_MAX) : null)
	);

	const saveExcerpt = debounce(() => {
		const next = normalizeExcerpt(excerptDraft);
		if (next === draft.excerpt) return;
		commitEdited({ excerpt: next });
	}, JOBSPEC_EXCERPT_SAVE_MS);

	onDestroy(() => {
		noticeTimer?.cancel();
		saveExcerpt.flush();
	});

	$effect(() => {
		const view = resolveApplicationJobSpec(job, jobSpec);
		if (!shouldPersistResolvedJobSpec(view, jobSpec)) return;
		if (lastSilentHash === view.spec.sourceHash) return;
		const announce = view.silentRederive && (lastSilentHash !== null || Boolean(jobSpec));
		lastSilentHash = view.spec.sourceHash;
		saveExcerpt.cancel();
		persist(view.spec, { silentUpdated: announce, deferSave: true });
	});

	function emitSave(next: ApplicationJobSpec) {
		onSave?.(next, boundApplicationId);
	}

	function persist(
		next: ApplicationJobSpec,
		opts: { silentUpdated?: boolean; deferSave?: boolean } = {}
	) {
		draft = next;
		excerptDraft = next.excerpt;
		if (opts.silentUpdated) showUpdatedNotice();
		if (opts.deferSave) queueMicrotask(() => emitSave(next));
		else emitSave(next);
	}

	function dismissUpdated() {
		const active = document.activeElement;
		const wasInNotice =
			active instanceof HTMLElement && Boolean(active.closest('[data-jobspec-updated]'));
		noticeTimer?.cancel();
		noticeTimer = null;
		updatedNotice = false;
		if (wasInNotice) {
			queueMicrotask(() => document.getElementById('jobspec-heading')?.focus());
		}
	}

	function showUpdatedNotice() {
		updatedNotice = true;
		noticeTimer?.cancel();
		noticeTimer = startUpdatedNoticeTimer(dismissUpdated, updatedNoticeMs);
		if (noticeInteractionPaused) noticeTimer.pause();
	}

	function commitEdited(partial: Partial<ApplicationJobSpec>) {
		persist({
			keywords: normalizeKeywords(partial.keywords ?? draft.keywords),
			mustHave: normalizeMustHave(partial.mustHave ?? draft.mustHave),
			excerpt: normalizeExcerpt(partial.excerpt ?? excerptDraft),
			edited: true,
			sourceHash: draft.sourceHash
		});
	}

	function addKeyword() {
		const result = addChip('keyword', keywordDraft, draft.keywords);
		keywordError = result.error ? chipError('keyword', keywordDraft, draft.keywords, lang) : null;
		if (result.error) return;
		keywordDraft = '';
		commitEdited({ keywords: result.next });
	}

	function addMustHave() {
		const result = addChip('mustHave', mustHaveDraft, draft.mustHave);
		mustHaveError = result.error
			? chipError('mustHave', mustHaveDraft, draft.mustHave, lang)
			: null;
		if (result.error) return;
		mustHaveDraft = '';
		commitEdited({ mustHave: result.next });
	}

	function removeKeyword(index: number) {
		commitEdited({ keywords: draft.keywords.filter((_, i) => i !== index) });
	}

	function removeMustHave(index: number) {
		commitEdited({ mustHave: draft.mustHave.filter((_, i) => i !== index) });
	}

	function renameKeyword(index: number, value: string): boolean {
		const next = draft.keywords.map((item, i) => (i === index ? value : item));
		const error = chipError(
			'keyword',
			value,
			draft.keywords.filter((_, i) => i !== index),
			lang
		);
		if (error) {
			keywordError = error;
			return false;
		}
		keywordError = null;
		commitEdited({ keywords: next });
		return true;
	}

	function renameMustHave(index: number, value: string): boolean {
		const next = draft.mustHave.map((item, i) => (i === index ? value : item));
		const error = chipError(
			'mustHave',
			value,
			draft.mustHave.filter((_, i) => i !== index),
			lang
		);
		if (error) {
			mustHaveError = error;
			return false;
		}
		mustHaveError = null;
		commitEdited({ mustHave: next });
		return true;
	}

	function onExcerptInput(event: Event) {
		const el = event.currentTarget;
		const caret =
			el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
				? (el.selectionStart ?? excerptDraft.length)
				: excerptDraft.length;
		const before = excerptDraft;
		const clipped = clipExcerptInput(excerptDraft, caret);
		excerptDraft = clipped.value;
		if (
			clipped.value !== before &&
			(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement)
		) {
			queueMicrotask(() => el.setSelectionRange(clipped.caret, clipped.caret));
		}
		saveExcerpt();
	}

	function onExcerptBlur() {
		saveExcerpt.flush();
	}

	function rederive() {
		saveExcerpt.cancel();
		const next = deriveApplicationJobSpec(job);
		keywordError = null;
		mustHaveError = null;
		dismissUpdated();
		persist(next);
	}
</script>

<section class="jobspec-view space-y-4" data-jobspec-view aria-labelledby="jobspec-heading">
	<div class="space-y-1">
		<h3 id="jobspec-heading" class="font-display text-lg font-semibold text-ink" tabindex="-1">
			{copy.title}
		</h3>
		<p class="text-sm text-ink-muted">{copy.lead}</p>
	</div>

	<div
		class="jobspec-updated"
		data-jobspec-updated
		data-notice-paused={noticeInteractionPaused ? 'true' : 'false'}
		role="status"
		onmouseenter={() => noticeGate.mouseenter()}
		onmouseleave={() => noticeGate.mouseleave()}
		onfocusin={() => noticeGate.focusin()}
		onfocusout={(event) => noticeGate.focusout(event)}
	>
		<p class="text-xs text-ink-muted" data-jobspec="updated" aria-live="polite">
			{updatedNotice ? copy.updated : ''}
		</p>
		{#if updatedNotice}
			<Button variant="text" class="jobspec-updated__dismiss" onclick={dismissUpdated}>
				<span class="sr-only">{copy.dismissUpdated}</span>
				<span aria-hidden="true">×</span>
			</Button>
		{/if}
	</div>

	{#if stale}
		<div class="jobspec-stale space-y-3" data-jobspec="stale" role="status">
			<p class="text-sm text-ink">{copy.stale}</p>
			<Button variant="outlined" class="action-caution" onclick={() => (confirmOpen = true)}>
				<ActionIcon kind="warning" />{copy.rederive}
			</Button>
		</div>
	{/if}

	<div class="space-y-2">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<p class="text-sm font-medium text-ink">{copy.keywords}</p>
			<p class="text-xs text-ink-muted" data-jobspec="keyword-count">
				{copy.count(draft.keywords.length, JOBSPEC_KEYWORD_MAX)}
			</p>
		</div>
		<ul class="jobspec-chips" aria-label={copy.keywords}>
			{#each draft.keywords as keyword, index (`kw-${index}-${keyword}`)}
				<li class="jobspec-chip">
					<label class="jobspec-chip__edit">
						<span class="sr-only">{copy.keywords} {index + 1}</span>
						<input
							class="jobspec-chip__input"
							value={keyword}
							maxlength={60}
							style="width: {Math.min(Math.max(keyword.length, 4), 28)}ch"
							onchange={(event) => {
								if (!renameKeyword(index, event.currentTarget.value)) {
									event.currentTarget.value = keyword;
								}
							}}
						/>
					</label>
					<Button variant="text" class="jobspec-chip__remove" onclick={() => removeKeyword(index)}>
						<span class="sr-only">{copy.removeKeyword(keyword)}</span>
						<span aria-hidden="true">×</span>
					</Button>
				</li>
			{/each}
		</ul>
		<form
			class="jobspec-add"
			onsubmit={(event) => {
				event.preventDefault();
				addKeyword();
			}}
		>
			<Field
				id="jobspec-keyword"
				label={copy.keywordField}
				hint={copy.keywordsHint}
				error={keywordMessage}
				bind:value={keywordDraft}
			/>
			<Button variant="outlined" class="action-add" type="submit">
				<ActionIcon kind="add" />{copy.addKeyword}
			</Button>
		</form>
	</div>

	<div class="space-y-2">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<p class="text-sm font-medium text-ink">{copy.mustHave}</p>
			<p class="text-xs text-ink-muted" data-jobspec="must-count">
				{copy.count(draft.mustHave.length, JOBSPEC_MUST_HAVE_MAX)}
			</p>
		</div>
		<ul class="jobspec-chips" aria-label={copy.mustHave}>
			{#each draft.mustHave as item, index (`mh-${index}-${item}`)}
				<li class="jobspec-chip">
					<label class="jobspec-chip__edit">
						<span class="sr-only">{copy.mustHave} {index + 1}</span>
						<input
							class="jobspec-chip__input"
							value={item}
							maxlength={120}
							style="width: {Math.min(Math.max(item.length, 4), 36)}ch"
							onchange={(event) => {
								if (!renameMustHave(index, event.currentTarget.value)) {
									event.currentTarget.value = item;
								}
							}}
						/>
					</label>
					<Button variant="text" class="jobspec-chip__remove" onclick={() => removeMustHave(index)}>
						<span class="sr-only">{copy.removeMustHave(item)}</span>
						<span aria-hidden="true">×</span>
					</Button>
				</li>
			{/each}
		</ul>
		<form
			class="jobspec-add"
			onsubmit={(event) => {
				event.preventDefault();
				addMustHave();
			}}
		>
			<Field
				id="jobspec-must"
				label={copy.mustHaveField}
				hint={copy.mustHaveHint}
				error={mustHaveMessage}
				bind:value={mustHaveDraft}
			/>
			<Button variant="outlined" class="action-add" type="submit">
				<ActionIcon kind="add" />{copy.addMustHave}
			</Button>
		</form>
	</div>

	<div class="space-y-2">
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<p class="text-sm font-medium text-ink">{copy.excerpt}</p>
			<p class="text-xs text-ink-muted" data-jobspec="excerpt-count">
				{copy.count(draft.excerpt.length, JOBSPEC_EXCERPT_CHARS)}
			</p>
		</div>
		<Field
			id="jobspec-excerpt"
			label={copy.excerpt}
			hint={copy.excerptHint}
			multiline
			class="jobspec-excerpt"
			maxlength={JOBSPEC_EXCERPT_CHARS}
			bind:value={excerptDraft}
			oninput={onExcerptInput}
			onblur={onExcerptBlur}
		/>
	</div>

	<Dialog
		bind:open={confirmOpen}
		title={copy.rederiveTitle}
		description={copy.rederiveDescription}
		confirmIntent="discard"
		confirmLabel={copy.rederiveConfirm}
		cancelLabel={copy.cancel}
		onConfirm={rederive}
	/>
</section>

<style>
	.jobspec-updated {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 1.5rem;
	}

	:global(.jobspec-updated__dismiss) {
		min-width: 2.5rem;
		min-height: 2.5rem;
		padding-inline: 0.35rem;
	}

	.jobspec-stale {
		border: 1px solid var(--intro-caution, var(--md-sys-color-tertiary));
		border-radius: var(--md-sys-shape-corner-medium);
		padding: 0.75rem 1rem;
		background: var(--canvas);
	}

	.jobspec-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.jobspec-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.15rem;
		max-width: 100%;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-full);
		background: var(--canvas);
		padding: 0.15rem 0.2rem 0.15rem 0.7rem;
	}

	.jobspec-chip__edit {
		min-width: 0;
		flex: 1 1 auto;
	}

	.jobspec-chip__input {
		width: 8rem;
		max-width: 100%;
		border: 0;
		background: transparent;
		color: var(--ink);
		font-family: var(--font-sans);
		font-size: var(--md-sys-typescale-label-large-size);
		line-height: var(--md-sys-typescale-label-large-line-height);
	}

	.jobspec-chip__input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.jobspec-add {
		display: grid;
		gap: 0.75rem;
	}

	@media (min-width: 640px) {
		.jobspec-add {
			grid-template-columns: 1fr auto;
			align-items: start;
		}
	}

	:global(.jobspec-excerpt) {
		min-height: 8rem;
		resize: vertical;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
