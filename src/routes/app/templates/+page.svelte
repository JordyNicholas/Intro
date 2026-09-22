<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { loadConnection } from '$lib/ai/connection-store';
	import type { CvSectionId, CvTemplate } from '$lib/domain/template';
	import {
		ALL_SECTIONS,
		listTemplates,
		loadPreferredTemplateId,
		saveCustomBlank,
		savePreferredTemplateId
	} from '$lib/cv/templates';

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

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto('/setup/ai');
			return;
		}
		templates = listTemplates();
		preferredId = loadPreferredTemplateId();
		const blank = templates.find((t) => t.id === 'blank');
		blankOrder = blank?.sections.length ? [...blank.sections] : [];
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
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Templates</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight">CV models</h1>
			<p class="max-w-2xl text-ink-muted leading-relaxed">
				Curated section orders inspired by institutional guidance. We use structure only — your
				Profile facts fill the CV. See <code class="text-sm">docs/models/README.md</code> for
				sources and copyright notes.
			</p>
		</div>

		{#if notice}
			<p class="text-sm text-accent" role="status">{notice}</p>
		{/if}

		<ul class="space-y-4">
			{#each templates.filter((t) => t.kind !== 'blank') as tpl}
				<li class="rounded-md border border-rule bg-surface px-4 py-4 space-y-3">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="space-y-1">
							<h2 class="font-display text-xl font-semibold">{tpl.name}</h2>
							<p class="text-sm text-ink-muted">{tpl.description}</p>
						</div>
						<button
							type="button"
							class="min-h-9 shrink-0 rounded-md px-3 text-sm {preferredId === tpl.id
								? 'bg-accent text-canvas'
								: 'border border-rule'}"
							onclick={() => selectPreferred(tpl.id)}
						>
							{preferredId === tpl.id ? 'Default' : 'Use as default'}
						</button>
					</div>
					<p class="text-xs text-ink-muted">
						Sections: {tpl.sections.join(' → ') || '(empty)'} · density {tpl.density}
					</p>
					{#if tpl.source}
						<p class="text-xs text-ink-muted leading-relaxed">
							Source: {tpl.source.name} — {tpl.source.org}.
							<a class="text-accent" href={tpl.source.url} target="_blank" rel="noreferrer"
								>{tpl.source.url}</a
							>
							{#if tpl.source.referenceFile}
								· local {tpl.source.referenceFile}
							{/if}
						</p>
						<p class="text-xs text-ink-muted italic">{tpl.source.notes}</p>
					{/if}
				</li>
			{/each}
		</ul>

		<section class="space-y-4 border-t border-rule/70 pt-8">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="space-y-1">
					<h2 class="font-display text-xl font-semibold">Blank</h2>
					<p class="text-sm text-ink-muted">
						Pick and order sections. Saved in this browser; use as the application default.
					</p>
				</div>
				<button
					type="button"
					class="min-h-9 shrink-0 rounded-md px-3 text-sm {preferredId === 'blank'
						? 'bg-accent text-canvas'
						: 'border border-rule'}"
					onclick={() => selectPreferred('blank')}
				>
					{preferredId === 'blank' ? 'Default' : 'Use as default'}
				</button>
			</div>

			<div class="flex flex-wrap gap-2">
				{#each ALL_SECTIONS as sid}
					<button
						type="button"
						class="min-h-9 rounded-md px-3 text-sm {blankOrder.includes(sid)
							? 'bg-accent text-canvas'
							: 'border border-rule bg-surface'}"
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
							class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rule px-3 py-2 text-sm"
						>
							<span>{i + 1}. {SECTION_LABELS[sid]}</span>
							<span class="flex gap-2">
								<button type="button" class="btn-secondary min-h-8 px-2" onclick={() => moveBlank(sid, -1)}
									>Up</button
								>
								<button type="button" class="btn-secondary min-h-8 px-2" onclick={() => moveBlank(sid, 1)}
									>Down</button
								>
							</span>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="text-sm text-ink-muted">No sections yet — toggle above to build an order.</p>
			{/if}

			<button type="button" class="btn-primary" onclick={saveBlank}>Save blank order</button>
		</section>

		<a href="/app" class="btn-secondary self-start no-underline">Back to studio</a>
	</div>
{/if}
