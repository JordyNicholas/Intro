<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { loadConnection } from '$lib/ai/connection-store';
	import type { CvSectionId, CvTemplate } from '$lib/domain/template';
	import {
		ALL_SECTIONS,
		listTemplates,
		loadPreferredTemplateId,
		saveCustomBlank,
		savePreferredTemplateId
	} from '$lib/cv/templates';
	import TemplatePreview from '$lib/components/cv/TemplatePreview.svelte';
	import SampleCvDialog from '$lib/components/cv/SampleCvDialog.svelte';
	import { loadWizardDraft } from '$lib/job/wizard-draft';

	const SECTION_LABELS: Record<CvSectionId, string> = {
		summary: 'Summary / Objective',
		experience: 'Experience',
		education: 'Education',
		skills: 'Skills',
		languages: 'Languages',
		links: 'Links',
		leadership: 'Leadership'
	};

	let templates = $state<CvTemplate[]>([]);
	let preferredId = $state('harvard-college');
	let blankOrder = $state<CvSectionId[]>([]);
	let notice = $state<string | null>(null);
	let ready = $state(false);
	let hasWizardDraft = $state(false);
	let sampleTemplate = $state<CvTemplate | null>(null);

	const returnTo = $derived(page.url.searchParams.get('return'));

	const blankPreview = $derived.by(() => {
		const blank = templates.find((t) => t.id === 'blank');
		if (!blank) return null;
		return { ...blank, sections: blankOrder };
	});

	onMount(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto('/setup/ai');
			return;
		}
		templates = listTemplates();
		preferredId = loadPreferredTemplateId();
		const blank = templates.find((t) => t.id === 'blank');
		blankOrder = blank?.sections?.length ? [...blank.sections] : [];
		hasWizardDraft = Boolean(loadWizardDraft());
		ready = true;
	});

	function selectPreferred(id: string) {
		preferredId = id;
		savePreferredTemplateId(id);
		notice = `Default template set to ${templates.find((t) => t.id === id)?.name ?? id}.`;
	}

	function toggleBlankSection(id: CvSectionId) {
		if (blankOrder.includes(id)) {
			blankOrder = blankOrder.filter((s) => s !== id);
		} else {
			blankOrder = [...blankOrder, id];
		}
	}

	function moveBlank(id: CvSectionId, dir: -1 | 1) {
		const i = blankOrder.indexOf(id);
		if (i < 0) return;
		const j = i + dir;
		if (j < 0 || j >= blankOrder.length) return;
		const next = [...blankOrder];
		const tmp = next[i]!;
		next[i] = next[j]!;
		next[j] = tmp;
		blankOrder = next;
	}

	function saveBlank() {
		if (!blankOrder.length) {
			notice = 'Pick at least one section before saving.';
			return;
		}
		saveCustomBlank(blankOrder);
		templates = listTemplates();
		selectPreferred('blank');
		notice = 'Blank section order saved.';
	}
</script>

<svelte:head>
	<title>Templates — Intro</title>
</svelte:head>

{#if ready}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-10 pb-16 sm:px-6">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Templates</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight">CV models</h1>
			<p class="max-w-2xl text-ink-muted leading-relaxed">
				Curated section orders. Click a miniature for a John Doe sample CV. Your Profile facts fill
				the real document.
			</p>
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<p class="status-note" data-tone="ok" role="status">
					<span class="status-note__label">Draft saved</span>
					Your job-target progress is waiting.
					<a class="text-accent" href="/app/applications/new">Return to application</a>
				</p>
			{/if}
		</div>

		{#if notice}
			<p class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">Updated</span>
				{notice}
			</p>
		{/if}

		<ul class="space-y-10">
			{#each templates.filter((t) => t.kind !== 'blank') as tpl}
				<li class="flex flex-col gap-4 border-t border-rule/70 pt-8 sm:flex-row sm:items-start">
					<div class="shrink-0 space-y-1">
						<TemplatePreview
							template={tpl}
							size="md"
							onOpenSample={() => (sampleTemplate = tpl)}
						/>
						<p class="text-xs text-ink-muted">Click for sample</p>
					</div>
					<div class="min-w-0 flex-1 space-y-3">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="space-y-1">
								<h2 class="font-display text-xl font-semibold">{tpl.name}</h2>
								<p class="text-sm text-ink-muted">{tpl.description}</p>
							</div>
							<button
								type="button"
								class={preferredId === tpl.id ? 'chip-btn-active' : 'chip-btn'}
								onclick={() => selectPreferred(tpl.id)}
							>
								{preferredId === tpl.id ? 'Default' : 'Use as default'}
							</button>
						</div>
						<p class="text-xs text-ink-muted">
							{tpl.sections.join(' → ') || '(empty)'} · density {tpl.density} · {tpl.headingStyle}
							headings
						</p>
						{#if tpl.source}
							<p class="text-xs text-ink-muted leading-relaxed">
								Source: {tpl.source.name} — {tpl.source.org}.
								<a class="text-accent" href={tpl.source.url} target="_blank" rel="noreferrer"
									>{tpl.source.url}</a
								>
							</p>
							<p class="text-xs text-ink-muted italic">{tpl.source.notes}</p>
						{/if}
					</div>
				</li>
			{/each}
		</ul>

		<section class="space-y-4 border-t border-rule/70 pt-10">
			<div class="flex flex-col gap-4 sm:flex-row sm:items-start">
				{#if blankPreview}
					<div class="shrink-0 space-y-1">
						<TemplatePreview
							template={blankPreview}
							size="md"
							onOpenSample={() => (sampleTemplate = blankPreview)}
						/>
						<p class="text-xs text-ink-muted">Click for sample</p>
					</div>
				{/if}
				<div class="min-w-0 flex-1 space-y-4">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="space-y-1">
							<h2 class="font-display text-xl font-semibold">Blank</h2>
							<p class="text-sm text-ink-muted">
								Toggle sections to build an order, then save. Use as the application default.
							</p>
						</div>
						<button
							type="button"
							class={preferredId === 'blank' ? 'chip-btn-active' : 'chip-btn'}
							onclick={() => selectPreferred('blank')}
						>
							{preferredId === 'blank' ? 'Default' : 'Use as default'}
						</button>
					</div>

					<div class="flex flex-wrap gap-2" role="group" aria-label="Blank CV sections">
						{#each ALL_SECTIONS as sid}
							<button
								type="button"
								class={blankOrder.includes(sid) ? 'chip-btn-active' : 'chip-btn'}
								aria-pressed={blankOrder.includes(sid)}
								onclick={() => toggleBlankSection(sid)}
							>
								{SECTION_LABELS[sid]}
							</button>
						{/each}
					</div>

					{#if blankOrder.length}
						<ol class="space-y-2">
							{#each blankOrder as sid, i}
								<li
									class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 py-2 text-sm"
								>
									<span>{i + 1}. {SECTION_LABELS[sid]}</span>
									<span class="flex gap-2">
										<button
											type="button"
											class="btn-outline min-h-8 px-2 text-sm"
											onclick={() => moveBlank(sid, -1)}>Up</button
										>
										<button
											type="button"
											class="btn-outline min-h-8 px-2 text-sm"
											onclick={() => moveBlank(sid, 1)}>Down</button
										>
									</span>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="text-sm text-ink-muted">No sections yet — toggle above to build an order.</p>
					{/if}

					<button type="button" class="btn-primary" onclick={saveBlank}>Save blank order</button>
				</div>
			</div>
		</section>

		<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-8">
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<a href="/app/applications/new" class="btn-primary no-underline">Return to application</a>
			{/if}
			<a href="/app" class="btn-outline no-underline">Back to studio</a>
		</div>
	</div>
{/if}

{#if sampleTemplate}
	<SampleCvDialog
		template={sampleTemplate}
		open={true}
		onClose={() => (sampleTemplate = null)}
	/>
{/if}
