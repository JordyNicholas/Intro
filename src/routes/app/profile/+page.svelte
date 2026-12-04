<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getContext, onMount } from 'svelte';
	import type { Profile } from '$lib/domain/profile';
	import { loadProfile, saveProfile, clearProfile } from '$lib/profile/store';
	import { mergeProfiles } from '$lib/profile/merge';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { showNotice } from '$lib/ux/notice';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import { loadStudioLang } from '$lib/ux/studio-lang';
	import { connectionMissingApiKey, loadConnection } from '$lib/ai/connection-store';
	import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
	import { cryptoRandomId } from '$lib/domain/profile';

	type BusyAction = 'file' | 'file-li' | 'url' | 'paste-cv' | 'paste-li' | null;
	type Panel = 'import' | 'review';

	let profile = $state<Profile | null>(null);
	let busyAction = $state<BusyAction>(null);
	let error = $state<string | null>(null);
	let errorOn = $state<BusyAction>(null);

	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.profile);
	let fileInput = $state<HTMLInputElement | null>(null);
	let liFileInput = $state<HTMLInputElement | null>(null);
	let cvPasteButton = $state<HTMLButtonElement | null>(null);
	let urlButton = $state<HTMLButtonElement | null>(null);
	let liPasteButton = $state<HTMLButtonElement | null>(null);
	let pasteCvText = $state('');
	let pasteLiText = $state('');
	let url = $state('');
	let fileName = $state<string | null>(null);
	let liFileName = $state<string | null>(null);
	let assist = $state(false);
	let canAssist = $state(false);
	let panel = $state<Panel>('import');
	let paneSurface = $state<HTMLElement>();
	let lastPanel: Panel | undefined;

	$effect(() => {
		const current = panel;
		const previous = lastPanel;
		const surface = paneSurface;
		lastPanel = current;
		if (surface && previous && current !== previous) {
			const animation = enterWorkspaceSurface(surface, current === 'review' ? 1 : -1);
			return () => animation?.cancel();
		}
	});

	let importSlow = $state(false);
	let importWait: ReturnType<typeof openWait> | null = null;

	const returnTo = $derived(page.url.searchParams.get('return'));
	const busy = $derived(busyAction !== null);
	const cvBusy = $derived(busyAction === 'file' || busyAction === 'paste-cv');
	const liBusy = $derived(
		busyAction === 'file-li' || busyAction === 'url' || busyAction === 'paste-li'
	);

	function focusImportControl(action: BusyAction) {
		const target =
			action === 'file'
				? fileInput
				: action === 'file-li'
					? liFileInput
					: action === 'paste-cv'
						? cvPasteButton
						: action === 'url'
							? urlButton
							: action === 'paste-li'
								? liPasteButton
								: null;
		queueMicrotask(() => target?.focus());
	}

	function failImport(action: Exclude<BusyAction, null>, message: string) {
		errorOn = action;
		error = message;
		queueMicrotask(() => document.getElementById('import-action-error')?.focus());
	}

	function dismissImportError(next: BusyAction) {
		const previous = errorOn;
		const hadError = Boolean(error);
		error = null;
		errorOn = null;
		if (hadError && previous && previous === next) focusImportControl(previous);
	}

	$effect(() => {
		if (!browser) return;
		profile = loadProfile();
		const connection = loadConnection();
		const nextCanAssist = Boolean(
			connection && connection.status === 'ready' && !connectionMissingApiKey(connection)
		);
		canAssist = nextCanAssist;
		if (!nextCanAssist) assist = false;
	});

	onMount(() => {
		panel = loadProfile() ? 'review' : 'import';
	});

	function applyIncoming(incoming: Profile, message: string, tone: 'ok' | 'caution' = 'ok') {
		profile = mergeProfiles(profile, incoming);
		saveProfile(profile!);
		showNotice({
			tone,
			label: tone === 'caution' ? copy.caution : copy.updated,
			message,
			persist: tone === 'caution'
		});
		panel = 'review';
	}

	function beginImport(): AbortSignal {
		importWait?.finish();
		importWait = openWait((slow) => {
			importSlow = slow;
		});
		return importWait.signal;
	}

	function endImport() {
		importWait?.finish();
		importWait = null;
	}

	function cancelImport() {
		importWait?.cancel();
	}

	async function ingestFile(file: File, source: 'cv' | 'linkedin') {
		const action = source === 'linkedin' ? 'file-li' : 'file';
		busyAction = action;
		dismissImportError(action);
		if (source === 'linkedin') liFileName = file.name;
		else fileName = file.name;
		const signal = beginImport();
		try {
			const body = new FormData();
			body.set('file', file);
			body.set('source', source);
			if (assist) {
				body.set('assist', 'true');
				body.set('lang', loadStudioLang());
				const connection = loadConnection();
				if (connection) body.set('connection', JSON.stringify(connection));
			}
			const res = await fetch('/api/profile/ingest-file', { method: 'POST', body, signal });
			const data = await res.json();
			if (!data.ok) {
				failImport(action, data.message ?? t.uploadFailed);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			const had = Boolean(profile);
			const linkedInPdf = data.parser === 'linkedin-pdf';
			const message = linkedInPdf
				? t.mergedLinkedInPdf(had)
				: source === 'linkedin'
					? t.mergedGeneralOnLinkedIn(file.name, had)
					: t.mergedCv(file.name, had);
			applyIncoming(data.profile as Profile, `${message}${viaNote}`);
		} catch (err) {
			if (!isAbortError(err)) failImport(action, t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	async function onFileChange(event: Event, source: 'cv' | 'linkedin') {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) await ingestFile(file, source);
		input.value = '';
	}

	async function ingestPaste(kind: 'cv' | 'linkedin') {
		const text = kind === 'cv' ? pasteCvText : pasteLiText;
		const action = kind === 'cv' ? 'paste-cv' : 'paste-li';
		busyAction = action;
		dismissImportError(action);
		const signal = beginImport();
		try {
			const res = await fetch('/api/profile/ingest-paste', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					text,
					assist,
					lang: loadStudioLang(),
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (!data.ok) {
				failImport(action, data.message ?? t.pasteFailed);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			const label = kind === 'cv' ? t.cvPaste : t.liPaste;
			applyIncoming(data.profile as Profile, `${t.mergedPaste(label, Boolean(profile))}${viaNote}`);
		} catch (err) {
			if (!isAbortError(err)) failImport(action, t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	async function ingestUrl() {
		busyAction = 'url';
		dismissImportError('url');
		const signal = beginImport();
		try {
			const res = await fetch('/api/profile/ingest-url', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					url,
					assist,
					lang: loadStudioLang(),
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (!data.ok) {
				failImport('url', data.message ?? t.urlFailed);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			const bestEffort = data.warning === 'url_best_effort';
			applyIncoming(
				data.profile as Profile,
				`${bestEffort ? t.urlBestEffort : t.mergedUrl(Boolean(profile))}${viaNote}`,
				bestEffort ? 'caution' : 'ok'
			);
		} catch (err) {
			if (!isAbortError(err)) failImport('url', t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	function persistEdits() {
		if (!profile) return;
		saveProfile(profile);
		if (returnTo === '/app/applications/new') {
			void goto(resolve('/app/applications/new'));
			return;
		}
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.profileSaved,
			localize: (c) => ({ label: c.updated, message: c.profile.profileSaved })
		});
	}

	function resetProfile() {
		if (!confirmInterrupt(t.clearReason)) return;
		clearProfile();
		profile = null;
		fileName = null;
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.profileCleared,
			localize: (c) => ({ label: c.updated, message: c.profile.profileCleared })
		});
		error = null;
		errorOn = null;
		panel = 'import';
	}

	function loadSampleProfile() {
		if (profile && !confirmInterrupt(t.sampleReason)) return;
		const sample = johnDoeSampleProfile();
		profile = { ...sample, id: cryptoRandomId(), updatedAt: new Date().toISOString() };
		saveProfile(profile);
		panel = 'review';
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.sampleLoaded,
			localize: (c) => ({ label: c.updated, message: c.profile.sampleLoaded })
		});
		error = null;
		errorOn = null;
		fileName = null;
	}

	function addEducation() {
		if (!profile) return;
		profile.education = [
			...profile.education,
			{ id: cryptoRandomId(), school: '', degree: '', details: [] }
		];
	}

	function removeEducation(id: string) {
		if (!profile) return;
		profile.education = profile.education.filter((e) => e.id !== id);
	}
</script>

<svelte:head>
	<title>{t.title}</title>
</svelte:head>

<div class="studio-entry flex max-w-[88rem] flex-1 flex-col gap-8">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
			{profile?.identity.fullName?.trim() || (profile ? copy.home.unnamed : copy.home.noProfile)}
		</h1>
		<p class="max-w-3xl text-ink-muted leading-relaxed">
			{#if panel === 'import'}
				{t.importLead}
			{:else}
				{t.reviewLead}
			{/if}
		</p>
		{#if returnTo === '/app/applications/new'}
			<p class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">{t.neededLabel}</span>
				{t.neededBody}
			</p>
		{/if}
	</div>

	{#if profile}
		<div
			class="flex flex-wrap gap-2 border-b border-rule/70 pb-1"
			role="group"
			aria-label={t.panelsAria}
		>
			<button
				type="button"
				aria-controls="profile-content"
				aria-pressed={panel === 'import'}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'import'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'import')}
			>
				{t.importTab}
			</button>
			<button
				type="button"
				aria-controls="profile-content"
				aria-pressed={panel === 'review'}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'review'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'review')}
			>
				{t.reviewTab}
			</button>
		</div>
	{/if}

	<div id="profile-content" class="space-y-6" bind:this={paneSurface}>
		{#if panel === 'import'}
			<section class="space-y-6">
				<label class="flex items-start gap-3 text-sm text-ink">
					<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
					<span>
						{t.assist}
						<span class="block text-ink-muted">
							{#if canAssist}
								{t.assistOn}
							{:else}
								{t.assistOff}
							{/if}
						</span>
					</span>
				</label>

				<div class="grid gap-6 lg:grid-cols-2 lg:gap-8">
					<!-- CV column -->
					<div
						class="studio-entry-panel flex flex-col gap-5 p-5 sm:p-6"
						aria-labelledby="import-cv-heading"
						aria-busy={cvBusy}
					>
						{#if cvBusy}
							<BusyBar label={busyAction === 'file' ? t.readingFile : t.structuring} />
							{#if importSlow}
								<button type="button" class="btn-outline self-start" onclick={cancelImport}
									>{copy.cancel}</button
								>
							{/if}
						{/if}
						<div class="space-y-1 border-b border-rule/60 pb-4">
							<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
								{t.sourceA}
							</p>
							<h2 id="import-cv-heading" class="font-display text-xl font-semibold text-ink">
								{t.cvHeading}
							</h2>
							<p class="text-sm text-ink-muted leading-relaxed">{t.cvLead}</p>
						</div>

						<div class="space-y-3">
							<h3 class="text-sm font-semibold text-ink">{t.uploadCv}</h3>
							<p class="text-sm text-ink-muted">{t.uploadCvHint}</p>
							<div class="flex flex-wrap items-center gap-3">
								<label class="file-btn relative">
									{busyAction === 'file' ? t.readingFile : t.chooseFile}
									<input
										bind:this={fileInput}
										type="file"
										accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
										onchange={(event) => onFileChange(event, 'cv')}
										disabled={busy}
									/>
								</label>
								{#if fileName}
									<span class="text-sm text-ink-muted">{fileName}</span>
								{/if}
							</div>
							{#if error && errorOn === 'file'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.pasteCv}</h3>
							<label class="block space-y-1.5">
								<span class="text-sm text-ink-muted">{t.fullCv}</span>
								<textarea
									class="field-input min-h-32 py-3"
									bind:value={pasteCvText}
									placeholder={t.cvPlaceholder}
									disabled={busy}></textarea>
							</label>
							<button
								type="button"
								class="btn-outline self-start"
								bind:this={cvPasteButton}
								disabled={busy || pasteCvText.trim().length < 40}
								onclick={() => ingestPaste('cv')}
							>
								{busyAction === 'paste-cv' ? t.structuring : t.addCvPaste}
							</button>
							{#if error && errorOn === 'paste-cv'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>
					</div>

					<!-- LinkedIn column -->
					<div
						class="studio-entry-panel flex flex-col gap-5 p-5 sm:p-6"
						aria-labelledby="import-li-heading"
						aria-busy={liBusy}
					>
						{#if liBusy}
							<BusyBar
								label={busyAction === 'url'
									? t.fetching
									: busyAction === 'file-li'
										? t.readingFile
										: t.structuring}
							/>
							{#if importSlow}
								<button type="button" class="btn-outline self-start" onclick={cancelImport}
									>{copy.cancel}</button
								>
							{/if}
						{/if}
						<div class="space-y-1 border-b border-rule/60 pb-4">
							<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
								{t.sourceB}
							</p>
							<h2 id="import-li-heading" class="font-display text-xl font-semibold text-ink">
								{t.liHeading}
							</h2>
							<p class="text-sm text-ink-muted leading-relaxed">{t.liLead}</p>
						</div>

						<div class="space-y-3">
							<h3 class="text-sm font-semibold text-ink">{t.profileUrl}</h3>
							<p class="text-sm text-ink-muted">{t.urlHint}</p>
							<label class="block space-y-1.5">
								<span class="text-sm text-ink-muted">{t.url}</span>
								<input
									class="field-input"
									type="url"
									placeholder={t.urlPlaceholder}
									bind:value={url}
									disabled={busy}
								/>
							</label>
							<button
								type="button"
								class="btn-primary self-start"
								bind:this={urlButton}
								disabled={busy || !url.trim()}
								onclick={ingestUrl}
							>
								{busyAction === 'url' ? t.fetching : t.addFromUrl}
							</button>
							{#if error && errorOn === 'url'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.uploadLi}</h3>
							<p class="text-sm text-ink-muted">{t.uploadLiHint}</p>
							<div class="flex flex-wrap items-center gap-3">
								<label class="file-btn file-btn-outline">
									{busyAction === 'file-li' ? t.readingFile : t.chooseLi}
									<input
										bind:this={liFileInput}
										type="file"
										accept=".pdf,application/pdf"
										onchange={(event) => onFileChange(event, 'linkedin')}
										disabled={busy}
									/>
								</label>
								{#if liFileName}
									<span class="text-sm text-ink-muted">{liFileName}</span>
								{/if}
							</div>
							{#if error && errorOn === 'file-li'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.pasteLi}</h3>
							<label class="block space-y-1.5">
								<span class="text-sm text-ink-muted">{t.about}</span>
								<textarea
									class="field-input min-h-32 py-3"
									bind:value={pasteLiText}
									placeholder={t.liPlaceholder}
									disabled={busy}></textarea>
							</label>
							<button
								type="button"
								class="btn-outline self-start"
								bind:this={liPasteButton}
								disabled={busy || pasteLiText.trim().length < 40}
								onclick={() => ingestPaste('linkedin')}
							>
								{busyAction === 'paste-li' ? t.structuring : t.addLiPaste}
							</button>
							{#if error && errorOn === 'paste-li'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 border-t border-rule/50 pt-4">
					<div class="space-y-1">
						<p class="text-sm text-ink-muted">{t.demo}</p>
						<button type="button" class="btn-outline" disabled={busy} onclick={loadSampleProfile}>
							{t.loadSample}
						</button>
					</div>
					{#if !profile}
						<a href={resolve('/app')} class="btn-outline self-start no-underline"
							>{copy.backToStudio}</a
						>
					{/if}
				</div>
			</section>
		{/if}

		{#if panel === 'review' && profile}
			{#if profile.needsUserInput.length}
				<div class="status-note" data-tone="caution" role="status">
					<span class="status-note__label">{t.needsReview}</span>
					{profile.needsUserInput.join(', ')}
				</div>
			{/if}
			{#if profile.rawSources.length}
				<p class="text-sm text-ink-muted">
					{t.sourcesMerged}: {profile.rawSources.map((s) => `${s.kind} (${s.label})`).join(' · ')}
				</p>
			{/if}

			<div class="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
				<div class="space-y-8">
					<section
						class="studio-entry-panel space-y-4 p-5 sm:p-6"
						aria-labelledby="review-identity"
					>
						<h2 id="review-identity" class="font-display text-xl font-semibold">{t.identity}</h2>
						<div class="grid gap-4 sm:grid-cols-2">
							<label class="block space-y-1.5 sm:col-span-2">
								<span class="text-sm font-medium text-ink">{t.fullName}</span>
								<input class="field-input" bind:value={profile.identity.fullName} />
							</label>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">{t.email}</span>
								<input class="field-input" bind:value={profile.identity.email} />
							</label>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">{t.phone}</span>
								<input class="field-input" bind:value={profile.identity.phone} />
							</label>
							<label class="block space-y-1.5 sm:col-span-2">
								<span class="text-sm font-medium text-ink">{t.headline}</span>
								<input class="field-input" bind:value={profile.identity.headline} />
							</label>
							<label class="block space-y-1.5 sm:col-span-2">
								<span class="text-sm font-medium text-ink">{t.location}</span>
								<input class="field-input" bind:value={profile.identity.location} />
							</label>
							<label class="block space-y-1.5 sm:col-span-2">
								<span class="text-sm font-medium text-ink">{t.summary}</span>
								<textarea class="field-input min-h-28 py-3" bind:value={profile.summary}></textarea>
							</label>
						</div>
					</section>

					<section
						class="studio-entry-panel space-y-4 p-5 sm:p-6"
						aria-labelledby="review-experience"
					>
						<h2 id="review-experience" class="font-display text-xl font-semibold">
							{t.experience(profile.experience.length)}
						</h2>
						{#each profile.experience as job, i (job.id)}
							<article class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0">
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.titleField}</span>
									<input class="field-input" bind:value={job.title} />
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.company}</span>
									<input class="field-input" bind:value={job.company} />
								</label>
								<div class="grid grid-cols-2 gap-3">
									<label class="block space-y-1.5">
										<span class="text-sm font-medium text-ink">{t.start}</span>
										<input class="field-input" bind:value={job.start} />
									</label>
									<label class="block space-y-1.5">
										<span class="text-sm font-medium text-ink">{t.end}</span>
										<input class="field-input" bind:value={job.end} />
									</label>
								</div>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.location}</span>
									<input class="field-input" bind:value={job.location} />
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.bullets}</span>
									<textarea
										class="field-input min-h-24 py-3"
										value={job.bullets.join('\n')}
										oninput={(e) => {
											profile!.experience[i].bullets = (e.currentTarget.value || '')
												.split('\n')
												.map((s) => s.trim())
												.filter(Boolean);
										}}></textarea>
								</label>
							</article>
						{:else}
							<p class="text-sm text-ink-muted">
								{t.noExperience}
							</p>
						{/each}
					</section>
				</div>

				<div class="space-y-8">
					<section
						class="studio-entry-panel space-y-4 p-5 sm:p-6"
						aria-labelledby="review-education"
					>
						<div class="flex flex-wrap items-center justify-between gap-2">
							<h2 id="review-education" class="font-display text-xl font-semibold">
								{t.education(profile.education.length)}
							</h2>
							<button type="button" class="btn-outline text-xs" onclick={addEducation}
								>{t.add}</button
							>
						</div>
						{#each profile.education as ed (ed.id)}
							<article class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0">
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.degree}</span>
									<input class="field-input" bind:value={ed.degree} />
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">{t.school}</span>
									<input class="field-input" bind:value={ed.school} />
								</label>
								<div class="grid grid-cols-2 gap-3">
									<label class="block space-y-1.5">
										<span class="text-sm font-medium text-ink">{t.start}</span>
										<input class="field-input" bind:value={ed.start} />
									</label>
									<label class="block space-y-1.5">
										<span class="text-sm font-medium text-ink">{t.end}</span>
										<input class="field-input" bind:value={ed.end} />
									</label>
								</div>
								<button
									type="button"
									class="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline"
									onclick={() => removeEducation(ed.id)}
								>
									{t.remove}
								</button>
							</article>
						{:else}
							<p class="text-sm text-ink-muted">{t.noEducation}</p>
						{/each}
					</section>

					<section class="studio-entry-panel space-y-4 p-5 sm:p-6" aria-labelledby="review-skills">
						<h2 id="review-skills" class="font-display text-xl font-semibold">{t.skillsHeading}</h2>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">{t.skills}</span>
							<textarea
								class="field-input min-h-20 py-3"
								value={profile.skills.join(', ')}
								oninput={(e) => {
									profile!.skills = e.currentTarget.value
										.split(',')
										.map((s) => s.trim())
										.filter(Boolean);
								}}></textarea>
						</label>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">{t.languages}</span>
							<input
								class="field-input"
								value={profile.languages.join(', ')}
								oninput={(e) => {
									profile!.languages = e.currentTarget.value
										.split(',')
										.map((s) => s.trim())
										.filter(Boolean);
								}}
							/>
						</label>
					</section>

					<section class="studio-entry-panel space-y-4 p-5 sm:p-6" aria-labelledby="review-links">
						<h2 id="review-links" class="font-display text-xl font-semibold">{t.links}</h2>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">{t.urls}</span>
							<textarea
								class="field-input min-h-20 py-3"
								value={profile.links.join('\n')}
								oninput={(e) => {
									profile!.links = e.currentTarget.value
										.split('\n')
										.map((s) => s.trim())
										.filter(Boolean);
								}}></textarea>
						</label>
					</section>

					<section class="studio-entry-panel space-y-4 p-5 sm:p-6" aria-labelledby="review-certs">
						<h2 id="review-certs" class="font-display text-xl font-semibold">{t.certs}</h2>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">{t.onePerLine}</span>
							<textarea
								class="field-input min-h-24 py-3"
								value={(profile.certifications ?? []).join('\n')}
								oninput={(e) => {
									profile!.certifications = e.currentTarget.value
										.split('\n')
										.map((s) => s.trim())
										.filter(Boolean);
								}}></textarea>
						</label>
					</section>
				</div>
			</div>

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<button type="button" class="btn-primary" onclick={persistEdits}>
					{returnTo === '/app/applications/new' ? t.saveAndContinue : t.save}
				</button>
				{#if returnTo === '/app/applications/new'}
					<a
						href={resolve('/app/applications/new')}
						class="btn-secondary no-underline"
						onclick={() => saveProfile(profile!)}>{t.continueToJob}</a
					>
				{/if}
				<button type="button" class="btn-outline" onclick={() => (panel = 'import')}
					>{t.importMore}</button
				>
				<button type="button" class="btn-outline" onclick={resetProfile}>{t.clear}</button>
				<a href={resolve('/app')} class="btn-outline no-underline">{copy.backToStudio}</a>
			</div>
		{/if}
	</div>
</div>
