<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import type { Profile } from '$lib/domain/profile';
	import { loadProfile, saveProfile, clearProfile, profileSummaryLabel } from '$lib/profile/store';
	import { mergeProfiles } from '$lib/profile/merge';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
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
	let info = $state<string | null>(null);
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

	function applyIncoming(incoming: Profile, message: string) {
		profile = mergeProfiles(profile, incoming);
		saveProfile(profile!);
		info = message;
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
		info = null;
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
				failImport(action, data.message ?? 'Upload failed.');
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			const linkedInPdf = data.parser === 'linkedin-pdf';
			const message = linkedInPdf
				? profile
					? `Merged the LinkedIn PDF export into your profile.${viaNote}`
					: `Imported the LinkedIn PDF export. Add a CV next if it fills gaps.${viaNote}`
				: source === 'linkedin'
					? profile
						? `Merged ${file.name} into your profile with the general parser.${viaNote}`
						: `Read ${file.name} with the general parser and saved it on the LinkedIn source.${viaNote}`
					: profile
						? `Merged facts from ${file.name} into your profile.${viaNote}`
						: `Imported from ${file.name}. Add LinkedIn next if it fills gaps — sources merge.${viaNote}`;
			applyIncoming(data.profile as Profile, message);
		} catch (err) {
			if (!isAbortError(err)) failImport(action, 'Could not reach the ingest endpoint.');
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
		info = null;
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
				failImport(action, data.message ?? 'Paste ingest failed.');
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			const label = kind === 'cv' ? 'CV paste' : 'LinkedIn paste';
			applyIncoming(
				data.profile as Profile,
				profile
					? `Merged ${label} into your profile.${viaNote}`
					: `Structured from ${label}. Review fields — you can still add the other source.${viaNote}`
			);
		} catch (err) {
			if (!isAbortError(err)) failImport(action, 'Could not reach the ingest endpoint.');
		} finally {
			endImport();
			busyAction = null;
		}
	}

	async function ingestUrl() {
		busyAction = 'url';
		dismissImportError('url');
		info = null;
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
				failImport('url', data.message ?? 'URL ingest failed.');
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			applyIncoming(
				data.profile as Profile,
				data.warning === 'url_best_effort'
					? `URL import is best-effort — merged where possible. Double-check every field.${viaNote}`
					: profile
						? `Merged LinkedIn / URL into your profile.${viaNote}`
						: `Imported from URL. Review fields — add a CV export if gaps remain.${viaNote}`
			);
		} catch (err) {
			if (!isAbortError(err)) failImport('url', 'Could not reach the ingest endpoint.');
		} finally {
			endImport();
			busyAction = null;
		}
	}

	function persistEdits() {
		if (!profile) return;
		saveProfile(profile);
		info = 'Profile saved.';
	}

	function resetProfile() {
		if (!confirmInterrupt('Clearing the profile removes imported facts from this browser.')) {
			return;
		}
		clearProfile();
		profile = null;
		fileName = null;
		info = 'Profile cleared.';
		error = null;
		errorOn = null;
		panel = 'import';
	}

	function loadSampleProfile() {
		if (
			profile &&
			!confirmInterrupt('Loading the sample replaces your current profile in this browser.')
		) {
			return;
		}
		const sample = johnDoeSampleProfile();
		profile = { ...sample, id: cryptoRandomId(), updatedAt: new Date().toISOString() };
		saveProfile(profile);
		panel = 'review';
		info =
			'Loaded John Doe sample profile for demos — replace with your own before a real application.';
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
	<title>Profile — Intro</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Profile</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight">
			{profileSummaryLabel(profile)}
		</h1>
		<p class="max-w-3xl text-ink-muted leading-relaxed">
			{#if panel === 'import'}
				Bring a <strong class="font-medium text-ink">CV</strong> and/or
				<strong class="font-medium text-ink">LinkedIn</strong> — file, link, or paste. Use one source
				alone, or both so they complement each other; Intro merges instead of replacing.
			{:else}
				Review the structured fields. Import again anytime to merge more from CV or LinkedIn.
			{/if}
		</p>
		{#if returnTo === '/app/applications/new'}
			<p class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">Needed for applications</span>
				Import or confirm your profile, then continue to target the job.
			</p>
		{/if}
	</div>

	{#if profile}
		<div
			class="flex flex-wrap gap-2 border-b border-rule/70 pb-1"
			role="tablist"
			aria-label="Profile panels"
		>
			<button
				type="button"
				role="tab"
				aria-selected={panel === 'import'}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'import'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'import')}
			>
				Import
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={panel === 'review'}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'review'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'review')}
			>
				Review
			</button>
		</div>
	{/if}

	{#if info}
		<div class="status-note" data-tone="ok" role="status">
			<span class="status-note__label">Updated</span>
			{info}
		</div>
	{/if}

	{#if panel === 'import'}
		<section class="space-y-6">
			<label class="flex items-start gap-3 text-sm text-ink">
				<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
				<span>
					Use AI to refine structure after import
					<span class="block text-ink-muted">
						{#if canAssist}
							Heuristic parse first; LLM normalize only keeps facts grounded in the source text.
						{:else}
							Connect a ready AI provider under Connection to enable assist.
						{/if}
					</span>
				</span>
			</label>

			<div class="grid gap-6 lg:grid-cols-2 lg:gap-8">
				<!-- CV column -->
				<div
					class="flex flex-col gap-5 border border-rule/70 p-5 sm:p-6"
					aria-labelledby="import-cv-heading"
					aria-busy={cvBusy}
				>
					{#if cvBusy}
						<BusyBar label={busyAction === 'file' ? 'Reading file…' : 'Structuring…'} />
						{#if importSlow}
							<button type="button" class="btn-outline self-start" onclick={cancelImport}
								>Cancel</button
							>
						{/if}
					{/if}
					<div class="space-y-1 border-b border-rule/60 pb-4">
						<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">Source A</p>
						<h2 id="import-cv-heading" class="font-display text-xl font-semibold text-ink">
							Curriculum (CV)
						</h2>
						<p class="text-sm text-ink-muted leading-relaxed">
							PDF/DOCX export, or paste the CV text. Standalone is enough; pairing with LinkedIn
							fills gaps.
						</p>
					</div>

					<div class="space-y-3">
						<h3 class="text-sm font-semibold text-ink">Upload PDF / DOCX</h3>
						<p class="text-sm text-ink-muted">Recommended when you already trust the export.</p>
						<div class="flex flex-wrap items-center gap-3">
							<label class="file-btn relative">
								{busyAction === 'file' ? 'Reading file…' : 'Choose file'}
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
								<span class="status-note__label">Import issue</span>
								{error}
							</p>
						{/if}
					</div>

					<div class="space-y-3 border-t border-rule/50 pt-5">
						<h3 class="text-sm font-semibold text-ink">Or paste CV text</h3>
						<label class="block space-y-1.5">
							<span class="text-sm text-ink-muted">Full CV copy</span>
							<textarea
								class="field-input min-h-32 py-3"
								bind:value={pasteCvText}
								placeholder="Paste CV text here…"
								disabled={busy}></textarea>
						</label>
						<button
							type="button"
							class="btn-outline self-start"
							bind:this={cvPasteButton}
							disabled={busy || pasteCvText.trim().length < 40}
							onclick={() => ingestPaste('cv')}
						>
							{busyAction === 'paste-cv' ? 'Structuring…' : 'Add CV paste'}
						</button>
						{#if error && errorOn === 'paste-cv'}
							<p
								id="import-action-error"
								tabindex="-1"
								class="status-note"
								data-tone="fail"
								role="alert"
							>
								<span class="status-note__label">Import issue</span>
								{error}
							</p>
						{/if}
					</div>
				</div>

				<!-- LinkedIn column -->
				<div
					class="flex flex-col gap-5 border border-rule/70 p-5 sm:p-6"
					aria-labelledby="import-li-heading"
					aria-busy={liBusy}
				>
					{#if liBusy}
						<BusyBar
							label={busyAction === 'url'
								? 'Fetching…'
								: busyAction === 'file-li'
									? 'Reading file…'
									: 'Structuring…'}
						/>
						{#if importSlow}
							<button type="button" class="btn-outline self-start" onclick={cancelImport}
								>Cancel</button
							>
						{/if}
					{/if}
					<div class="space-y-1 border-b border-rule/60 pb-4">
						<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">Source B</p>
						<h2 id="import-li-heading" class="font-display text-xl font-semibold text-ink">
							LinkedIn / web
						</h2>
						<p class="text-sm text-ink-muted leading-relaxed">
							Profile URL, a LinkedIn PDF export, or pasted text. Works alone, or merge after a CV
							import.
						</p>
					</div>

					<div class="space-y-3">
						<h3 class="text-sm font-semibold text-ink">Profile URL</h3>
						<p class="text-sm text-ink-muted">
							LinkedIn or personal site — often blocked; keep a PDF handy as backup.
						</p>
						<label class="block space-y-1.5">
							<span class="text-sm text-ink-muted">URL</span>
							<input
								class="field-input"
								type="url"
								placeholder="https://www.linkedin.com/in/…"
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
							{busyAction === 'url' ? 'Fetching…' : 'Add from URL'}
						</button>
						{#if error && errorOn === 'url'}
							<p
								id="import-action-error"
								tabindex="-1"
								class="status-note"
								data-tone="fail"
								role="alert"
							>
								<span class="status-note__label">Import issue</span>
								{error}
							</p>
						{/if}
					</div>

					<div class="space-y-3 border-t border-rule/50 pt-5">
						<h3 class="text-sm font-semibold text-ink">Upload LinkedIn PDF</h3>
						<p class="text-sm text-ink-muted">
							Save to PDF on LinkedIn. That export has its own parser.
						</p>
						<div class="flex flex-wrap items-center gap-3">
							<label class="file-btn file-btn-outline">
								{busyAction === 'file-li' ? 'Reading file…' : 'Choose LinkedIn PDF'}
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
								<span class="status-note__label">Import issue</span>
								{error}
							</p>
						{/if}
					</div>

					<div class="space-y-3 border-t border-rule/50 pt-5">
						<h3 class="text-sm font-semibold text-ink">Or paste LinkedIn text</h3>
						<label class="block space-y-1.5">
							<span class="text-sm text-ink-muted">About / experience copy</span>
							<textarea
								class="field-input min-h-32 py-3"
								bind:value={pasteLiText}
								placeholder="Paste LinkedIn profile text here…"
								disabled={busy}></textarea>
						</label>
						<button
							type="button"
							class="btn-outline self-start"
							bind:this={liPasteButton}
							disabled={busy || pasteLiText.trim().length < 40}
							onclick={() => ingestPaste('linkedin')}
						>
							{busyAction === 'paste-li' ? 'Structuring…' : 'Add LinkedIn paste'}
						</button>
						{#if error && errorOn === 'paste-li'}
							<p
								id="import-action-error"
								tabindex="-1"
								class="status-note"
								data-tone="fail"
								role="alert"
							>
								<span class="status-note__label">Import issue</span>
								{error}
							</p>
						{/if}
					</div>
				</div>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-3 border-t border-rule/50 pt-4">
				<div class="space-y-1">
					<p class="text-sm text-ink-muted">
						Demo only — load a fictional sample (not for real applications).
					</p>
					<button type="button" class="btn-outline" disabled={busy} onclick={loadSampleProfile}>
						Load John Doe sample
					</button>
				</div>
				{#if !profile}
					<a href={resolve('/app')} class="btn-outline self-start no-underline">Back to studio</a>
				{/if}
			</div>
		</section>
	{/if}

	{#if panel === 'review' && profile}
		{#if profile.needsUserInput.length}
			<div class="status-note" data-tone="fail" role="status">
				<span class="status-note__label">Needs review</span>
				{profile.needsUserInput.join(', ')}
			</div>
		{/if}
		{#if profile.rawSources.length}
			<p class="text-sm text-ink-muted">
				Sources merged: {profile.rawSources.map((s) => `${s.kind} (${s.label})`).join(' · ')}
			</p>
		{/if}

		<div class="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
			<div class="space-y-8">
				<section
					class="space-y-4 border border-rule/70 p-5 sm:p-6"
					aria-labelledby="review-identity"
				>
					<h2 id="review-identity" class="font-display text-xl font-semibold">Identity</h2>
					<div class="grid gap-4 sm:grid-cols-2">
						<label class="block space-y-1.5 sm:col-span-2">
							<span class="text-sm font-medium text-ink">Full name</span>
							<input class="field-input" bind:value={profile.identity.fullName} />
						</label>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">Email</span>
							<input class="field-input" bind:value={profile.identity.email} />
						</label>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium text-ink">Phone</span>
							<input class="field-input" bind:value={profile.identity.phone} />
						</label>
						<label class="block space-y-1.5 sm:col-span-2">
							<span class="text-sm font-medium text-ink">Headline</span>
							<input class="field-input" bind:value={profile.identity.headline} />
						</label>
						<label class="block space-y-1.5 sm:col-span-2">
							<span class="text-sm font-medium text-ink">Location</span>
							<input class="field-input" bind:value={profile.identity.location} />
						</label>
						<label class="block space-y-1.5 sm:col-span-2">
							<span class="text-sm font-medium text-ink">Summary</span>
							<textarea class="field-input min-h-28 py-3" bind:value={profile.summary}></textarea>
						</label>
					</div>
				</section>

				<section
					class="space-y-4 border border-rule/70 p-5 sm:p-6"
					aria-labelledby="review-experience"
				>
					<h2 id="review-experience" class="font-display text-xl font-semibold">
						Experience ({profile.experience.length})
					</h2>
					{#each profile.experience as job, i (job.id)}
						<article class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0">
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Title</span>
								<input class="field-input" bind:value={job.title} />
							</label>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Company</span>
								<input class="field-input" bind:value={job.company} />
							</label>
							<div class="grid grid-cols-2 gap-3">
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Start</span>
									<input class="field-input" bind:value={job.start} />
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">End</span>
									<input class="field-input" bind:value={job.end} />
								</label>
							</div>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Location</span>
								<input class="field-input" bind:value={job.location} />
							</label>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Bullets (one per line)</span>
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
							No experience yet — import a CV or LinkedIn source.
						</p>
					{/each}
				</section>
			</div>

			<div class="space-y-8">
				<section
					class="space-y-4 border border-rule/70 p-5 sm:p-6"
					aria-labelledby="review-education"
				>
					<div class="flex flex-wrap items-center justify-between gap-2">
						<h2 id="review-education" class="font-display text-xl font-semibold">
							Education ({profile.education.length})
						</h2>
						<button type="button" class="btn-outline text-xs" onclick={addEducation}>Add</button>
					</div>
					{#each profile.education as ed (ed.id)}
						<article class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0">
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">Degree</span>
								<input class="field-input" bind:value={ed.degree} />
							</label>
							<label class="block space-y-1.5">
								<span class="text-sm font-medium text-ink">School</span>
								<input class="field-input" bind:value={ed.school} />
							</label>
							<div class="grid grid-cols-2 gap-3">
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">Start</span>
									<input class="field-input" bind:value={ed.start} />
								</label>
								<label class="block space-y-1.5">
									<span class="text-sm font-medium text-ink">End</span>
									<input class="field-input" bind:value={ed.end} />
								</label>
							</div>
							<button
								type="button"
								class="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline"
								onclick={() => removeEducation(ed.id)}
							>
								Remove
							</button>
						</article>
					{:else}
						<p class="text-sm text-ink-muted">No education entries yet.</p>
					{/each}
				</section>

				<section class="space-y-4 border border-rule/70 p-5 sm:p-6" aria-labelledby="review-skills">
					<h2 id="review-skills" class="font-display text-xl font-semibold">Skills & languages</h2>
					<label class="block space-y-1.5">
						<span class="text-sm font-medium text-ink">Skills (comma-separated)</span>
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
						<span class="text-sm font-medium text-ink">Languages (comma-separated)</span>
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

				<section class="space-y-4 border border-rule/70 p-5 sm:p-6" aria-labelledby="review-links">
					<h2 id="review-links" class="font-display text-xl font-semibold">Links</h2>
					<label class="block space-y-1.5">
						<span class="text-sm font-medium text-ink">URLs (one per line)</span>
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

				<section class="space-y-4 border border-rule/70 p-5 sm:p-6" aria-labelledby="review-certs">
					<h2 id="review-certs" class="font-display text-xl font-semibold">Certifications</h2>
					<label class="block space-y-1.5">
						<span class="text-sm font-medium text-ink">One per line</span>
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
			<button type="button" class="btn-primary" onclick={persistEdits}>Save profile</button>
			{#if returnTo === '/app/applications/new'}
				<a href={resolve('/app/applications/new')} class="btn-secondary no-underline"
					>Continue to job</a
				>
			{/if}
			<button type="button" class="btn-outline" onclick={() => (panel = 'import')}
				>Import more</button
			>
			<button type="button" class="btn-outline" onclick={resetProfile}>Clear</button>
			<a href={resolve('/app')} class="btn-outline no-underline">Back to studio</a>
		</div>
	{/if}
</div>
