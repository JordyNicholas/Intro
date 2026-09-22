<script lang="ts">
	import { browser } from '$app/environment';
	import type { Profile } from '$lib/domain/profile';
	import { loadProfile, saveProfile, clearProfile, profileSummaryLabel } from '$lib/profile/store';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';

	type Mode = 'file' | 'url' | 'paste';

	let profile = $state<Profile | null>(null);
	let mode = $state<Mode>('file');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let info = $state<string | null>(null);
	let pasteText = $state('');
	let url = $state('');
	let fileInput: HTMLInputElement | undefined = $state();

	$effect(() => {
		if (!browser) return;
		profile = loadProfile();
	});

	async function ingestFile(file: File) {
		busy = true;
		error = null;
		info = null;
		try {
			const body = new FormData();
			body.set('file', file);
			const res = await fetch('/api/profile/ingest-file', { method: 'POST', body });
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Upload failed.';
				return;
			}
			profile = data.profile as Profile;
			saveProfile(profile!);
			info = `Imported from ${file.name}. Review fields below — fix anything the parser missed.`;
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
			busy = false;
		}
	}

	async function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) await ingestFile(file);
		input.value = '';
	}

	async function ingestPaste() {
		busy = true;
		error = null;
		info = null;
		try {
			const res = await fetch('/api/profile/ingest-paste', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text: pasteText })
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Paste ingest failed.';
				return;
			}
			profile = data.profile as Profile;
			saveProfile(profile!);
			info = 'Structured from paste. Review and edit before generating documents.';
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
			busy = false;
		}
	}

	async function ingestUrl() {
		busy = true;
		error = null;
		info = null;
		try {
			const res = await fetch('/api/profile/ingest-url', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url })
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'URL ingest failed.';
				if (data.fallback === 'paste_or_pdf') mode = 'file';
				return;
			}
			profile = data.profile as Profile;
			saveProfile(profile!);
			info =
				data.warning === 'url_best_effort'
					? 'URL import is best-effort. Double-check every field.'
					: 'Imported from URL. Review fields below.';
		} catch {
			error = 'Could not reach the ingest endpoint.';
		} finally {
			busy = false;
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
		info = 'Profile cleared.';
		error = null;
	}
</script>

<svelte:head>
	<title>Profile — Intro</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Profile</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight">
			{profileSummaryLabel(profile)}
		</h1>
		<p class="max-w-2xl text-ink-muted leading-relaxed">
			Priority: <strong>PDF/DOCX export</strong> → URL → paste. Everything becomes one structured
			profile you can edit. LinkedIn URLs often block fetch — keep a PDF export handy.
		</p>
	</div>

	<!-- mode tabs -->
	<div class="flex flex-wrap gap-2" role="tablist" aria-label="Import method">
		{#each [
			{ id: 'file' as const, label: 'PDF / DOCX' },
			{ id: 'url' as const, label: 'URL' },
			{ id: 'paste' as const, label: 'Paste' }
		] as tab}
			<button
				type="button"
				role="tab"
				aria-selected={mode === tab.id}
				class="min-h-10 rounded-md px-4 text-sm font-medium transition-colors {mode === tab.id
					? 'bg-accent text-canvas'
					: 'border border-rule bg-surface text-ink hover:border-accent'}"
				onclick={() => (mode = tab.id)}
			>
				{tab.label}
			</button>
		{/each}
	</div>

	{#if mode === 'file'}
		<div class="rounded-md border border-rule bg-surface px-4 py-5 space-y-3">
			<p class="text-sm text-ink-muted">Upload a CV export (.pdf or .docx).</p>
			<input
				bind:this={fileInput}
				class="block w-full text-sm text-ink"
				type="file"
				accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
				onchange={onFileChange}
				disabled={busy}
			/>
		</div>
	{:else if mode === 'url'}
		<div class="rounded-md border border-rule bg-surface px-4 py-5 space-y-3">
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Profile URL</span>
				<input class="field-input" type="url" placeholder="https://…" bind:value={url} />
			</label>
			<button type="button" class="btn-primary" disabled={busy || !url.trim()} onclick={ingestUrl}>
				{busy ? 'Fetching…' : 'Fetch URL'}
			</button>
		</div>
	{:else}
		<div class="rounded-md border border-rule bg-surface px-4 py-5 space-y-3">
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Paste CV / LinkedIn text</span>
				<textarea
					class="field-input min-h-48 py-3"
					bind:value={pasteText}
					placeholder="Paste the full profile text here…"
				></textarea>
			</label>
			<button
				type="button"
				class="btn-primary"
				disabled={busy || pasteText.trim().length < 40}
				onclick={ingestPaste}
			>
				{busy ? 'Structuring…' : 'Structure paste'}
			</button>
		</div>
	{/if}

	{#if error}
		<p class="text-sm text-danger" role="alert">{error}</p>
	{/if}
	{#if info}
		<p class="text-sm text-accent" role="status">{info}</p>
	{/if}

	{#if profile}
		{#if profile.needsUserInput.length}
			<p class="text-sm text-ink-muted">
				Needs review: {profile.needsUserInput.join(', ')}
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
				{#each profile.experience as job, i}
					<div class="rounded-md border border-rule px-4 py-3 space-y-2">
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
							}}
						></textarea>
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
				<button type="button" class="btn-secondary" onclick={resetProfile}>Clear</button>
				<a href="/app" class="btn-secondary no-underline">Back to studio</a>
			</div>

			{#if profile.rawSources[0]}
				<p class="text-xs text-ink-muted">
					Source: {profile.rawSources[0].kind} · {profile.rawSources[0].label} ·
					{new Date(profile.rawSources[0].capturedAt).toLocaleString()}
				</p>
			{/if}
		</section>
	{/if}
</div>
