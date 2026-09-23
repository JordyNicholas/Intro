<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import type { Profile } from '$lib/domain/profile';
	import { loadProfile, saveProfile, clearProfile, profileSummaryLabel } from '$lib/profile/store';
	import { mergeProfiles } from '$lib/profile/merge';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { connectionMissingApiKey, loadConnection } from '$lib/ai/connection-store';
	import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
	import { cryptoRandomId } from '$lib/domain/profile';

	type BusyAction = 'file' | 'url' | 'paste' | null;
	type Panel = 'import' | 'review';

	let profile = $state<Profile | null>(null);
	let busyAction = $state<BusyAction>(null);
	let error = $state<string | null>(null);
	let info = $state<string | null>(null);
	let pasteText = $state('');
	let url = $state('');
	let fileName = $state<string | null>(null);
	let assist = $state(false);
	let canAssist = $state(false);
	let panel = $state<Panel>('import');
	let moreSourcesOpen = $state(false);

	const returnTo = $derived(page.url.searchParams.get('return'));
	const busy = $derived(busyAction !== null);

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

	async function ingestFile(file: File) {
		busyAction = 'file';
		error = null;
		info = null;
		fileName = file.name;
		try {
			const body = new FormData();
			body.set('file', file);
			if (assist) {
				body.set('assist', 'true');
				const connection = loadConnection();
				if (connection) body.set('connection', JSON.stringify(connection));
			}
			const res = await fetch('/api/profile/ingest-file', { method: 'POST', body });
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Upload failed.';
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			applyIncoming(
				data.profile as Profile,
				profile
					? `Merged facts from ${file.name} into your profile.${viaNote}`
					: `Imported from ${file.name}. Review fields, then add URL or paste if gaps remain.${viaNote}`
			);
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
			busyAction = null;
		}
	}

	async function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) await ingestFile(file);
		input.value = '';
	}

	async function ingestPaste() {
		busyAction = 'paste';
		error = null;
		info = null;
		try {
			const res = await fetch('/api/profile/ingest-paste', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					text: pasteText,
					assist,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Paste ingest failed.';
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			applyIncoming(
				data.profile as Profile,
				profile
					? `Merged paste into your profile.${viaNote}`
					: `Structured from paste. Review fields below.${viaNote}`
			);
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
			busyAction = null;
		}
	}

	async function ingestUrl() {
		busyAction = 'url';
		error = null;
		info = null;
		try {
			const res = await fetch('/api/profile/ingest-url', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					url,
					assist,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'URL ingest failed.';
				return;
			}
			const viaNote = data.via === 'llm' ? ' AI refined structure.' : '';
			applyIncoming(
				data.profile as Profile,
				data.warning === 'url_best_effort'
					? `URL import is best-effort — merged where possible. Double-check every field.${viaNote}`
					: profile
						? `Merged URL import into your profile.${viaNote}`
						: `Imported from URL. Review fields below.${viaNote}`
			);
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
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
		panel = 'import';
		moreSourcesOpen = false;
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
		fileName = null;
	}
</script>

<svelte:head>
	<title>Profile — Intro</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="motion-rise space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Profile</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight">
			{profileSummaryLabel(profile)}
		</h1>
		<p class="max-w-2xl text-ink-muted leading-relaxed">
			{#if panel === 'import'}
				Start with a PDF or DOCX you trust. URL and paste are optional ways to fill gaps.
			{:else}
				Review and edit the fields Intro structured. Import again anytime to merge more sources.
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
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm transition-colors {panel ===
				'import'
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
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm transition-colors {panel ===
				'review'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'review')}
			>
				Review
			</button>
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

			<div class="space-y-3">
				<h2 class="font-display text-lg font-semibold">PDF / DOCX</h2>
				<p class="text-sm text-ink-muted">Recommended — a CV export you already trust.</p>
				<div class="flex flex-wrap items-center gap-3">
					<label class="file-btn relative">
						{busyAction === 'file' ? 'Reading PDF…' : 'Choose file'}
						<input
							type="file"
							accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
							onchange={onFileChange}
							disabled={busy}
						/>
					</label>
					{#if fileName}
						<span class="text-sm text-ink-muted">{fileName}</span>
					{/if}
				</div>
			</div>

			<div class="space-y-2 border-t border-rule/50 pt-4">
				<p class="text-sm text-ink-muted">
					Showing Intro? Load a fictional sample profile — not for real applications.
				</p>
				<button type="button" class="btn-outline" disabled={busy} onclick={loadSampleProfile}>
					Load John Doe sample
				</button>
			</div>

			<details class="border-t border-rule/50 pt-4" bind:open={moreSourcesOpen}>
				<summary class="cursor-pointer text-sm font-medium text-ink">
					More sources — URL or paste
				</summary>
				<div class="mt-4 space-y-6">
					<div class="space-y-3">
						<h2 class="font-display text-lg font-semibold">URL</h2>
						<p class="text-sm text-ink-muted">
							LinkedIn or personal site — often blocked; keep a PDF handy as backup.
						</p>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium">Profile URL</span>
							<input class="field-input" type="url" placeholder="https://…" bind:value={url} />
						</label>
						<button
							type="button"
							class="btn-primary"
							disabled={busy || !url.trim()}
							onclick={ingestUrl}
						>
							{busyAction === 'url' ? 'Fetching…' : 'Add from URL'}
						</button>
					</div>

					<div class="space-y-3 border-t border-rule/50 pt-6">
						<h2 class="font-display text-lg font-semibold">Paste</h2>
						<p class="text-sm text-ink-muted">
							Drop LinkedIn text or CV copy to fill remaining gaps.
						</p>
						<label class="block space-y-1.5">
							<span class="text-sm font-medium">Paste CV / LinkedIn text</span>
							<textarea
								class="field-input min-h-40 py-3"
								bind:value={pasteText}
								placeholder="Paste the full profile text here…"></textarea>
						</label>
						<button
							type="button"
							class="btn-primary"
							disabled={busy || pasteText.trim().length < 40}
							onclick={ingestPaste}
						>
							{busyAction === 'paste' ? 'Structuring…' : 'Add from paste'}
						</button>
					</div>
				</div>
			</details>
		</section>
	{/if}

	{#if error}
		<div class="status-note" data-tone="fail" role="alert">
			<span class="status-note__label">Import issue</span>
			{error}
		</div>
	{/if}
	{#if info}
		<div class="status-note" data-tone="ok" role="status">
			<span class="status-note__label">Updated</span>
			{info}
		</div>
	{/if}

	{#if panel === 'review' && profile}
		{#if profile.needsUserInput.length}
			<div class="status-note" data-tone="fail" role="status">
				<span class="status-note__label">Needs review</span>
				{profile.needsUserInput.join(', ')}
			</div>
		{/if}
		{#if profile.rawSources.length}
			<p class="text-xs text-ink-muted">
				Sources: {profile.rawSources.map((s) => s.kind).join(' · ')}
			</p>
		{/if}

		<section class="space-y-4 border-t border-rule/70 pt-8">
			<h2 class="font-display text-xl font-semibold">Identity</h2>
			<div class="grid gap-3 sm:grid-cols-2">
				<label class="block space-y-1.5 sm:col-span-2">
					<span class="text-sm font-medium">Full name</span>
					<input class="field-input" bind:value={profile.identity.fullName} />
				</label>
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">Email</span>
					<input class="field-input" bind:value={profile.identity.email} />
				</label>
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">Phone</span>
					<input class="field-input" bind:value={profile.identity.phone} />
				</label>
				<label class="block space-y-1.5 sm:col-span-2">
					<span class="text-sm font-medium">Headline</span>
					<input class="field-input" bind:value={profile.identity.headline} />
				</label>
				<label class="block space-y-1.5 sm:col-span-2">
					<span class="text-sm font-medium">Location</span>
					<input class="field-input" bind:value={profile.identity.location} />
				</label>
			</div>

			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Summary</span>
				<textarea class="field-input min-h-28 py-3" bind:value={profile.summary}></textarea>
			</label>

			<div class="space-y-2">
				<h2 class="font-display text-xl font-semibold">Experience ({profile.experience.length})</h2>
				{#each profile.experience as job, i (job.id)}
					<div class="space-y-2 border-t border-rule/50 pt-3">
						<input class="field-input" placeholder="Title" bind:value={job.title} />
						<input class="field-input" placeholder="Company" bind:value={job.company} />
						<div class="grid grid-cols-2 gap-2">
							<input class="field-input" placeholder="Start" bind:value={job.start} />
							<input class="field-input" placeholder="End" bind:value={job.end} />
						</div>
						<textarea
							class="field-input min-h-24 py-3"
							placeholder="Bullets (one per line)"
							value={job.bullets.join('\n')}
							oninput={(e) => {
								profile!.experience[i].bullets = (e.currentTarget.value || '')
									.split('\n')
									.map((s) => s.trim())
									.filter(Boolean);
							}}></textarea>
					</div>
				{/each}
			</div>

			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Skills (comma-separated)</span>
				<input
					class="field-input"
					value={profile.skills.join(', ')}
					oninput={(e) => {
						profile!.skills = e.currentTarget.value
							.split(',')
							.map((s) => s.trim())
							.filter(Boolean);
					}}
				/>
			</label>

			<div class="flex flex-wrap gap-3 pt-2">
				<button type="button" class="btn-primary" onclick={persistEdits}>Save profile</button>
				{#if returnTo === '/app/applications/new'}
					<a href={resolve('/app/applications/new')} class="btn-primary no-underline"
						>Continue to job</a
					>
				{/if}
				<button type="button" class="btn-outline" onclick={() => (panel = 'import')}
					>Import more</button
				>
				<button type="button" class="btn-outline" onclick={resetProfile}>Clear</button>
				<a href={resolve('/app')} class="btn-outline no-underline">Back to studio</a>
			</div>
		</section>
	{:else if panel === 'import' && !profile}
		<a href={resolve('/app')} class="btn-outline self-start no-underline">Back to studio</a>
	{/if}
</div>
