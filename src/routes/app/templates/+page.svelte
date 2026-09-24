<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { loadConnection } from '$lib/ai/connection-store';
	import type { CvSectionId, CvTemplate } from '$lib/domain/template';
	import {
		ALL_SECTIONS,
		listTemplates,
		loadPreferredTemplateId,
		loadUploadedTemplate,
		saveCustomBlank,
		savePreferredTemplateId,
		saveUploadedTemplate,
		clearUploadedTemplate
	} from '$lib/cv/templates';
	import {
		buildUploadedTemplate,
		type InferredTemplateSchema
	} from '$lib/cv/infer-template-schema';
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
	let error = $state<string | null>(null);
	let ready = $state(false);
	let hasWizardDraft = $state(false);
	let sampleTemplate = $state<CvTemplate | null>(null);
	let uploading = $state(false);
	let inferred = $state<InferredTemplateSchema | null>(null);
	let uploadName = $state('');
	let uploadOrder = $state<CvSectionId[]>([]);
	let uploadedPreview = $state<CvTemplate | null>(null);

	const returnTo = $derived(page.url.searchParams.get('return'));

	const blankPreview = $derived.by(() => {
		const blank = templates.find((t) => t.id === 'blank');
		if (!blank) return null;
		return { ...blank, sections: blankOrder };
	});

	const draftUploadPreview = $derived.by(() => {
		if (!inferred) return uploadedPreview;
		return buildUploadedTemplate(inferred, {
			name: uploadName,
			sections: uploadOrder
		});
	});

	onMount(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto(resolve('/setup/ai'));
			return;
		}
		refreshTemplates();
		preferredId = loadPreferredTemplateId();
		const blank = templates.find((t) => t.id === 'blank');
		blankOrder = blank?.sections?.length ? [...blank.sections] : [];
		if (uploadedPreview) {
			uploadName = uploadedPreview.name;
			uploadOrder = [...uploadedPreview.sections];
		}
		hasWizardDraft = Boolean(loadWizardDraft());
		ready = true;
	});

	function refreshTemplates() {
		templates = listTemplates();
		uploadedPreview = loadUploadedTemplate();
	}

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
		refreshTemplates();
		selectPreferred('blank');
		notice = 'Blank section order saved.';
	}

	function toggleUploadSection(id: CvSectionId) {
		if (uploadOrder.includes(id)) {
			uploadOrder = uploadOrder.filter((s) => s !== id);
		} else {
			uploadOrder = [...uploadOrder, id];
		}
	}

	function moveUpload(id: CvSectionId, dir: -1 | 1) {
		const i = uploadOrder.indexOf(id);
		if (i < 0) return;
		const j = i + dir;
		if (j < 0 || j >= uploadOrder.length) return;
		const next = [...uploadOrder];
		const tmp = next[i]!;
		next[i] = next[j]!;
		next[j] = tmp;
		uploadOrder = next;
	}

	async function onUploadFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		uploading = true;
		error = null;
		notice = null;
		try {
			const form = new FormData();
			form.set('file', file);
			const res = await fetch('/api/templates/infer-from-file', {
				method: 'POST',
				body: form
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Could not infer a template from that file.';
				return;
			}
			inferred = data.inferred as InferredTemplateSchema;
			uploadName = inferred.suggestedName;
			uploadOrder = [...inferred.sections];
			notice =
				inferred.matchedHeadings.length > 0
					? `Inferred ${inferred.sections.length} sections from headings. Review and save.`
					: 'No clear headings found — started from a classic order. Edit and save.';
		} catch {
			error = 'Could not reach the template infer endpoint.';
		} finally {
			uploading = false;
		}
	}

	function saveUploaded() {
		if (!inferred && !uploadedPreview) {
			error = 'Upload a CV first.';
			return;
		}
		if (!uploadOrder.length) {
			error = 'Pick at least one section before saving.';
			return;
		}
		const base =
			inferred ??
			({
				sections: uploadOrder,
				density: uploadedPreview?.density ?? 'balanced',
				headingStyle: uploadedPreview?.headingStyle ?? 'plain',
				suggestedName: uploadName || 'Uploaded model',
				matchedHeadings: []
			} satisfies InferredTemplateSchema);
		const saved = saveUploadedTemplate(
			buildUploadedTemplate(base, {
				name: uploadName,
				sections: uploadOrder
			})
		);
		inferred = null;
		refreshTemplates();
		selectPreferred('uploaded');
		notice = `Uploaded model saved as “${saved.name}”.`;
	}

	function removeUploaded() {
		clearUploadedTemplate();
		inferred = null;
		uploadOrder = [];
		uploadName = '';
		refreshTemplates();
		if (preferredId === 'uploaded') selectPreferred('harvard-college');
		notice = 'Uploaded model removed.';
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
				Pick a curated model for most applications. Build a blank order or upload a CV only when you
				need a custom section map — clicks open a John Doe sample.
			</p>
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<p class="status-note" data-tone="ok" role="status">
					<span class="status-note__label">Draft saved</span>
					Your job-target progress is waiting.
					<a class="text-accent" href={resolve('/app/applications/new')}>Return to application</a>
				</p>
			{/if}
		</div>

		{#if notice}
			<p class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">Updated</span>
				{notice}
			</p>
		{/if}
		{#if error}
			<p class="status-note" data-tone="fail" role="alert">
				<span class="status-note__label">Couldn’t upload</span>
				{error}
			</p>
		{/if}

		<div class="content-fade">
			<ul class="space-y-10">
				{#each templates.filter((t) => t.kind === 'curated') as tpl (tpl.id)}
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
									<a
										class="text-accent"
										href={tpl.source.url}
										target="_blank"
										rel="external noreferrer">{tpl.source.url}</a
									>
								</p>
								<p class="text-xs text-ink-muted italic">{tpl.source.notes}</p>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</div>

		<details
			class="group border-t border-rule/70 pt-8"
			open={preferredId === 'blank' ||
				preferredId === 'uploaded' ||
				Boolean(inferred) ||
				Boolean(uploadedPreview)}
		>
			<summary
				class="cursor-pointer list-none font-display text-xl font-semibold text-ink marker:content-none [&::-webkit-details-marker]:hidden"
			>
				<span class="border-b border-transparent group-open:border-accent">Build your own</span>
				<span class="mt-1 block text-sm font-serif font-normal text-ink-muted">
					Blank section order or upload a CV to infer a model (structure only — not a layout clone).
				</span>
			</summary>

			<div class="mt-8 space-y-10">
				<section class="space-y-4">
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
									<h2 class="font-display text-lg font-semibold">Blank</h2>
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
								{#each ALL_SECTIONS as sid (sid)}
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
									{#each blankOrder as sid, i (sid)}
										<li
											class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 py-2 text-sm"
										>
											<span>{i + 1}. {SECTION_LABELS[sid]}</span>
											<span class="flex gap-2">
												<button type="button" class="btn-outline" onclick={() => moveBlank(sid, -1)}
													>Up</button
												>
												<button type="button" class="btn-outline" onclick={() => moveBlank(sid, 1)}
													>Down</button
												>
											</span>
										</li>
									{/each}
								</ol>
							{:else}
								<p class="text-sm text-ink-muted">
									No sections yet — toggle above to build an order.
								</p>
							{/if}

							<button type="button" class="btn-primary" onclick={saveBlank}>Save blank order</button
							>
						</div>
					</div>
				</section>

				<section class="space-y-4 border-t border-rule/50 pt-8">
					<div class="flex flex-col gap-4 sm:flex-row sm:items-start">
						{#if draftUploadPreview}
							<div class="shrink-0 space-y-1">
								<TemplatePreview
									template={draftUploadPreview}
									size="md"
									onOpenSample={() => (sampleTemplate = draftUploadPreview)}
								/>
								<p class="text-xs text-ink-muted">Click for sample</p>
							</div>
						{/if}
						<div class="min-w-0 flex-1 space-y-4">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="space-y-1">
									<h2 class="font-display text-lg font-semibold">From file</h2>
									<p class="text-sm text-ink-muted">
										Upload a PDF or DOCX. Intro maps headings to a section order — inspiration only.
									</p>
								</div>
								<button
									type="button"
									class={preferredId === 'uploaded' ? 'chip-btn-active' : 'chip-btn'}
									onclick={() => selectPreferred('uploaded')}
									disabled={!uploadedPreview && !inferred}
								>
									{preferredId === 'uploaded' ? 'Default' : 'Use as default'}
								</button>
							</div>

							<label class="file-btn inline-flex cursor-pointer">
								<input
									type="file"
									accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
									class="sr-only"
									onchange={onUploadFile}
									disabled={uploading}
								/>
								<span>{uploading ? 'Reading…' : 'Upload PDF or DOCX'}</span>
							</label>

							{#if inferred || uploadedPreview}
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Model name</span>
									<input class="field-input" type="text" bind:value={uploadName} />
								</label>

								<div class="flex flex-wrap gap-2" role="group" aria-label="Uploaded CV sections">
									{#each ALL_SECTIONS as sid (sid)}
										<button
											type="button"
											class={uploadOrder.includes(sid) ? 'chip-btn-active' : 'chip-btn'}
											aria-pressed={uploadOrder.includes(sid)}
											onclick={() => toggleUploadSection(sid)}
										>
											{SECTION_LABELS[sid]}
										</button>
									{/each}
								</div>

								{#if uploadOrder.length}
									<ol class="space-y-2">
										{#each uploadOrder as sid, i (sid)}
											<li
												class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 py-2 text-sm"
											>
												<span>{i + 1}. {SECTION_LABELS[sid]}</span>
												<span class="flex gap-2">
													<button
														type="button"
														class="btn-outline"
														onclick={() => moveUpload(sid, -1)}>Up</button
													>
													<button
														type="button"
														class="btn-outline"
														onclick={() => moveUpload(sid, 1)}>Down</button
													>
												</span>
											</li>
										{/each}
									</ol>
								{/if}

								<div class="flex flex-wrap gap-3">
									<button type="button" class="btn-primary" onclick={saveUploaded}
										>Save uploaded model</button
									>
									{#if uploadedPreview}
										<button type="button" class="btn-outline" onclick={removeUploaded}
											>Remove</button
										>
									{/if}
								</div>
							{/if}
						</div>
					</div>
				</section>
			</div>
		</details>

		<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-8">
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<a href={resolve('/app/applications/new')} class="btn-primary no-underline"
					>Return to application</a
				>
			{/if}
			<a href={resolve('/app')} class="btn-outline no-underline">Back to studio</a>
		</div>
	</div>
{:else}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-10 pb-16 sm:px-6">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Templates</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight">CV models</h1>
		</div>
		<div class="list-skeleton" aria-busy="true">
			<span class="list-skeleton__row" aria-hidden="true"></span>
			<span class="list-skeleton__row" aria-hidden="true"></span>
			<span class="list-skeleton__row" aria-hidden="true"></span>
		</div>
	</div>
{/if}

{#if sampleTemplate}
	<SampleCvDialog template={sampleTemplate} open={true} onClose={() => (sampleTemplate = null)} />
{/if}
