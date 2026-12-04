<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getContext, onMount, tick } from 'svelte';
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
	import { showNotice } from '$lib/ux/notice';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import {
		getLetterTemplate,
		listLetterTemplates,
		loadPreferredLetterTemplateId,
		savePreferredLetterTemplateId,
		type LetterTemplate
	} from '$lib/letter/templates';
	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.templates);

	let templates = $state<CvTemplate[]>([]);
	let preferredId = $state('harvard-college');
	let preferredLetter = $state('harvard-mcs');
	let gallery = $state<'cv' | 'letter'>('cv');
	const letters = listLetterTemplates();
	let galleryPanel = $state<HTMLElement>();
	let galleryMotion: Animation | undefined;
	let sampleLetter = $state<LetterTemplate>();
	let sampleHtml = $state('');
	let letterDialog = $state<HTMLDialogElement>();
	let previewRequest = 0;
	const galleryCopy = $derived(
		studioLang.current === 'pt'
			? {
					switch: 'Tipo de documento',
					cv: 'Modelos de CV',
					letter: 'Modelos de carta',
					lead: 'Compare a estrutura das cartas e escolha um modelo padrão.',
					preview: 'Ver exemplo de carta',
					sample: 'Carta fictícia',
					unavailable: 'Não foi possível abrir o exemplo.'
				}
			: {
					switch: 'Document type',
					cv: 'CV templates',
					letter: 'Cover letter templates',
					lead: 'Compare letter structures and choose a default model.',
					preview: 'Preview sample letter',
					sample: 'Fictional cover letter',
					unavailable: 'The sample could not be opened.'
				}
	);

	let blankOrder = $state<CvSectionId[]>([]);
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
		preferredLetter = getLetterTemplate(loadPreferredLetterTemplateId()).id;
		const blank = templates.find((t) => t.id === 'blank');
		blankOrder = blank?.sections?.length ? [...blank.sections] : [];
		if (uploadedPreview) {
			uploadName = uploadedPreview.name;
			uploadOrder = [...uploadedPreview.sections];
		}
		hasWizardDraft = Boolean(loadWizardDraft());
		ready = true;
	});

	async function switchGallery(next: 'cv' | 'letter') {
		if (gallery === next) return;
		previewRequest++;
		gallery = next;
		await tick();
		if (gallery !== next || !galleryPanel) return;
		galleryMotion?.cancel();
		galleryMotion = enterWorkspaceSurface(galleryPanel, next === 'letter' ? 1 : -1);
	}

	function selectPreferredLetter(template: LetterTemplate) {
		savePreferredLetterTemplateId(template.id);
		preferredLetter = template.id;
		showNotice({ tone: 'ok', label: copy.updated, message: t.defaultSet(template.name) });
	}

	async function previewLetter(template: LetterTemplate) {
		const request = ++previewRequest;
		try {
			const [{ buildLetterDeterministic }, { johnDoeSampleProfile }] = await Promise.all([
				import('$lib/letter/build'),
				import('$lib/cv/sample-profile')
			]);
			if (request !== previewRequest || gallery !== 'letter' || !letterDialog?.isConnected) return;
			const pt = template.defaultLang === 'pt';
			const jobTitle = pt ? 'Engenheiro de Software' : 'Software Engineer';
			const sample = buildLetterDeterministic({
				template,
				lang: pt ? 'pt' : 'en',
				profile: johnDoeSampleProfile(),
				approvedFacts: [],
				job: {
					source: 'paste',
					companyName: 'Example Works',
					jobTitle,
					rawText: jobTitle,
					keywords: []
				}
			});
			if (!sample.html) throw new Error('Empty preview');
			sampleLetter = template;
			sampleHtml = sample.html;
			await tick();
			if (request === previewRequest && letterDialog?.isConnected && !letterDialog.open)
				letterDialog.showModal();
		} catch {
			if (request === previewRequest)
				showNotice({ tone: 'fail', label: copy.caution, message: galleryCopy.unavailable });
		}
	}

	function refreshTemplates() {
		templates = listTemplates();
		uploadedPreview = loadUploadedTemplate();
	}

	function selectPreferred(id: string, quiet = false) {
		preferredId = id;
		savePreferredTemplateId(id);
		if (quiet) return;
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.defaultSet(templates.find((item) => item.id === id)?.name ?? id)
		});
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
			showNotice({ tone: 'caution', label: copy.caution, message: t.pickSection });
			return;
		}
		saveCustomBlank(blankOrder);
		refreshTemplates();
		selectPreferred('blank', true);
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.blankSaved,
			localize: (c) => ({ label: c.updated, message: c.templates.blankSaved })
		});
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
		try {
			const form = new FormData();
			form.set('file', file);
			const res = await fetch('/api/templates/infer-from-file', {
				method: 'POST',
				body: form
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? t.inferFailed;
				return;
			}
			inferred = data.inferred as InferredTemplateSchema;
			uploadName = inferred.suggestedName;
			uploadOrder = [...inferred.sections];
			showNotice({
				tone: 'ok',
				label: copy.updated,
				message:
					inferred.matchedHeadings.length > 0 ? t.inferred(inferred.sections.length) : t.noHeadings
			});
		} catch {
			error = t.inferUnreachable;
		} finally {
			uploading = false;
		}
	}

	function saveUploaded() {
		if (!inferred && !uploadedPreview) {
			error = t.uploadFirst;
			return;
		}
		if (!uploadOrder.length) {
			error = t.pickSection;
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
		selectPreferred('uploaded', true);
		showNotice({ tone: 'ok', label: copy.updated, message: t.uploadedSaved(saved.name) });
	}

	function removeUploaded() {
		clearUploadedTemplate();
		inferred = null;
		uploadOrder = [];
		uploadName = '';
		refreshTemplates();
		if (preferredId === 'uploaded') selectPreferred('harvard-college', true);
		showNotice({ tone: 'ok', label: copy.updated, message: t.uploadedRemoved });
	}
</script>

<svelte:head>
	<title>{t.title}</title>
</svelte:head>

{#if ready}
	<div class="studio-entry flex max-w-[74rem] flex-1 flex-col gap-8">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
				{gallery === 'cv' ? t.heading : galleryCopy.letter}
			</h1>
			<p class="max-w-2xl text-ink-muted leading-relaxed">
				{gallery === 'cv' ? t.lead : galleryCopy.lead}
			</p>
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<p class="status-note" data-tone="ok" role="status">
					<span class="status-note__label">{t.draftSaved}</span>
					{t.draftWaiting}
					<a class="text-accent" href={resolve('/app/applications/new')}>{t.returnToApplication}</a>
				</p>
			{/if}
		</div>

		{#if error}
			<p class="status-note" data-tone="fail" role="alert">
				<span class="status-note__label">{t.couldNotUpload}</span>
				{error}
			</p>
		{/if}

		<div class="flex flex-wrap gap-2" role="group" aria-label={galleryCopy.switch}>
			<button
				type="button"
				class={gallery === 'cv' ? 'chip-btn-active' : 'chip-btn'}
				aria-pressed={gallery === 'cv'}
				aria-controls="template-gallery"
				onclick={() => void switchGallery('cv')}>{galleryCopy.cv}</button
			>
			<button
				type="button"
				class={gallery === 'letter' ? 'chip-btn-active' : 'chip-btn'}
				aria-pressed={gallery === 'letter'}
				aria-controls="template-gallery"
				onclick={() => void switchGallery('letter')}>{galleryCopy.letter}</button
			>
		</div>
		<div id="template-gallery" class="space-y-5" bind:this={galleryPanel}>
			{#if gallery === 'cv'}
				<div class="content-fade">
					<ul class="space-y-5">
						{#each templates.filter((t) => t.kind === 'curated') as tpl (tpl.id)}
							<li
								class="studio-entry-panel flex flex-col gap-5 p-4 sm:flex-row sm:items-start sm:p-6"
							>
								<div class="shrink-0 space-y-1">
									<TemplatePreview
										template={tpl}
										size="md"
										lang={studioLang.current}
										onOpenSample={() => (sampleTemplate = tpl)}
									/>
									<p class="text-xs text-ink-muted">{t.clickSample}</p>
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
											{preferredId === tpl.id ? t.default : t.useDefault}
										</button>
									</div>
									<p class="text-xs text-ink-muted">
										{tpl.sections.join(' → ') || t.emptySections} · {t.density(
											tpl.density,
											tpl.headingStyle
										)}
									</p>
									{#if tpl.source}
										<p class="text-xs text-ink-muted leading-relaxed">
											{t.source(tpl.source.name, tpl.source.org)}
											<a
												class="text-accent break-all"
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
					class="studio-entry-panel group p-4 sm:p-6"
					open={preferredId === 'blank' ||
						preferredId === 'uploaded' ||
						Boolean(inferred) ||
						Boolean(uploadedPreview)}
				>
					<summary
						class="cursor-pointer list-none font-display text-xl font-semibold text-ink marker:content-none [&::-webkit-details-marker]:hidden"
					>
						<span class="border-b border-transparent group-open:border-accent">{t.buildOwn}</span>
						<span class="mt-1 block text-sm font-serif font-normal text-ink-muted">
							{t.buildOwnHint}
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
											lang={studioLang.current}
											onOpenSample={() => (sampleTemplate = blankPreview)}
										/>
										<p class="text-xs text-ink-muted">{t.clickSample}</p>
									</div>
								{/if}
								<div class="min-w-0 flex-1 space-y-4">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<div class="space-y-1">
											<h2 class="font-display text-lg font-semibold">{t.blank}</h2>
											<p class="text-sm text-ink-muted">
												{t.blankHint}
											</p>
										</div>
										<button
											type="button"
											class={preferredId === 'blank' ? 'chip-btn-active' : 'chip-btn'}
											onclick={() => selectPreferred('blank')}
										>
											{preferredId === 'blank' ? t.default : t.useDefault}
										</button>
									</div>

									<div class="flex flex-wrap gap-2" role="group" aria-label={t.blankSections}>
										{#each ALL_SECTIONS as sid (sid)}
											<button
												type="button"
												class={blankOrder.includes(sid) ? 'chip-btn-active' : 'chip-btn'}
												aria-pressed={blankOrder.includes(sid)}
												onclick={() => toggleBlankSection(sid)}
											>
												{t.sections[sid]}
											</button>
										{/each}
									</div>

									{#if blankOrder.length}
										<ol class="space-y-2">
											{#each blankOrder as sid, i (sid)}
												<li
													class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 py-2 text-sm"
												>
													<span>{i + 1}. {t.sections[sid]}</span>
													<span class="flex gap-2">
														<button
															type="button"
															class="btn-outline"
															onclick={() => moveBlank(sid, -1)}>{t.up}</button
														>
														<button
															type="button"
															class="btn-outline"
															onclick={() => moveBlank(sid, 1)}>{t.down}</button
														>
													</span>
												</li>
											{/each}
										</ol>
									{:else}
										<p class="text-sm text-ink-muted">
											{t.noSections}
										</p>
									{/if}

									<button type="button" class="btn-primary" onclick={saveBlank}
										>{t.saveBlank}</button
									>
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
											lang={studioLang.current}
											onOpenSample={() => (sampleTemplate = draftUploadPreview)}
										/>
										<p class="text-xs text-ink-muted">{t.clickSample}</p>
									</div>
								{/if}
								<div class="min-w-0 flex-1 space-y-4">
									<div class="flex flex-wrap items-start justify-between gap-3">
										<div class="space-y-1">
											<h2 class="font-display text-lg font-semibold">{t.fromFile}</h2>
											<p class="text-sm text-ink-muted">
												{t.fromFileHint}
											</p>
										</div>
										<button
											type="button"
											class={preferredId === 'uploaded' ? 'chip-btn-active' : 'chip-btn'}
											onclick={() => selectPreferred('uploaded')}
											disabled={!uploadedPreview && !inferred}
										>
											{preferredId === 'uploaded' ? t.default : t.useDefault}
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
										<span>{uploading ? t.reading : t.uploadFile}</span>
									</label>

									{#if inferred || uploadedPreview}
										<label class="block space-y-1.5">
											<span class="text-sm font-medium text-ink">{t.modelName}</span>
											<input class="field-input" type="text" bind:value={uploadName} />
										</label>

										<div class="flex flex-wrap gap-2" role="group" aria-label={t.uploadedSections}>
											{#each ALL_SECTIONS as sid (sid)}
												<button
													type="button"
													class={uploadOrder.includes(sid) ? 'chip-btn-active' : 'chip-btn'}
													aria-pressed={uploadOrder.includes(sid)}
													onclick={() => toggleUploadSection(sid)}
												>
													{t.sections[sid]}
												</button>
											{/each}
										</div>

										{#if uploadOrder.length}
											<ol class="space-y-2">
												{#each uploadOrder as sid, i (sid)}
													<li
														class="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 py-2 text-sm"
													>
														<span>{i + 1}. {t.sections[sid]}</span>
														<span class="flex gap-2">
															<button
																type="button"
																class="btn-outline"
																onclick={() => moveUpload(sid, -1)}>{t.up}</button
															>
															<button
																type="button"
																class="btn-outline"
																onclick={() => moveUpload(sid, 1)}>{t.down}</button
															>
														</span>
													</li>
												{/each}
											</ol>
										{/if}

										<div class="flex flex-wrap gap-3">
											<button type="button" class="btn-primary" onclick={saveUploaded}
												>{t.saveUploaded}</button
											>
											{#if uploadedPreview}
												<button type="button" class="btn-outline" onclick={removeUploaded}
													>{t.remove}</button
												>
											{/if}
										</div>
									{/if}
								</div>
							</div>
						</section>
					</div>
				</details>
			{:else}
				<ul class="m-0 list-none space-y-4 p-0">
					{#each letters as template (template.id)}
						<li class="studio-entry-panel space-y-3 p-4 sm:p-6">
							<h2 class="font-display text-xl font-semibold">{template.name}</h2>
							<p class="text-sm text-ink-muted">{template.description}</p>
							{#if template.source}
								<p class="text-xs text-ink-muted">
									{t.source(template.source.name, template.source.org)}
									{#if template.source.url}
										<a
											class="text-accent break-all"
											href={template.source.url}
											target="_blank"
											rel="external noreferrer">{template.source.url}</a
										>
									{/if}
								</p>
							{/if}
							<div class="flex flex-wrap gap-2">
								<button
									type="button"
									class="btn-outline"
									aria-label={`${galleryCopy.preview}: ${template.name}`}
									onclick={() => void previewLetter(template)}>{galleryCopy.preview}</button
								>
								<button
									type="button"
									class={preferredLetter === template.id ? 'chip-btn-active' : 'chip-btn'}
									aria-pressed={preferredLetter === template.id}
									aria-label={`${preferredLetter === template.id ? t.default : t.useDefault}: ${template.name}`}
									onclick={() => selectPreferredLetter(template)}
									>{preferredLetter === template.id ? t.default : t.useDefault}</button
								>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-8">
			{#if returnTo === '/app/applications/new' || hasWizardDraft}
				<a href={resolve('/app/applications/new')} class="btn-primary no-underline"
					>Return to application</a
				>
			{/if}
			<a href={resolve('/app')} class="btn-outline no-underline">{copy.backToStudio}</a>
		</div>
	</div>
{:else}
	<div class="studio-entry flex max-w-[74rem] flex-1 flex-col gap-8">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
				{t.heading}
			</h1>
		</div>
		<div class="list-skeleton" aria-busy="true">
			<span class="list-skeleton__row" aria-hidden="true"></span>
			<span class="list-skeleton__row" aria-hidden="true"></span>
			<span class="list-skeleton__row" aria-hidden="true"></span>
		</div>
	</div>
{/if}

{#if sampleTemplate}
	<SampleCvDialog
		template={sampleTemplate}
		open={true}
		lang={studioLang.current}
		onClose={() => (sampleTemplate = null)}
	/>
{/if}

<dialog
	bind:this={letterDialog}
	class="letter-sample studio-entry-panel"
	aria-labelledby="letter-sample-title"
>
	{#if sampleLetter}
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="space-y-1">
				<p class="text-sm text-ink-muted">{galleryCopy.sample}</p>
				<h2 id="letter-sample-title" class="font-display text-xl font-semibold">
					{sampleLetter.name}
				</h2>
			</div>
			<button type="button" class="btn-outline" onclick={() => letterDialog?.close()}
				>{copy.close}</button
			>
		</div>
		<div class="letter-sample-paper mt-4">
			<!-- The deterministic renderer escapes fields from the built-in fictional fixture. -->
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html sampleHtml}
		</div>
	{/if}
</dialog>

<style>
	.letter-sample {
		width: min(calc(100% - 1rem), 42rem);
		max-height: calc(100dvh - 1rem);
		padding: clamp(0.8rem, 3vw, 1.5rem);
		color: var(--ink);
		overflow: auto;
	}
	.letter-sample::backdrop {
		background: #111626aa;
	}
	.letter-sample-paper {
		padding: clamp(0.8rem, 4vw, 2rem);
		background: var(--intro-fit-preview-paper);
		color: var(--intro-fit-preview-ink);
		font-family: Georgia, serif;
		overflow-wrap: anywhere;
	}
</style>
