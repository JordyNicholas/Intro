<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Application, CompanyFact } from '$lib/domain/application';
	import { approvedFacts } from '$lib/domain/application';
	import { deleteApplication, getApplication, saveApplication } from '$lib/job/store';
	import { loadConnection } from '$lib/ai/connection-store';
	import { loadProfile } from '$lib/profile/store';
	import LetterEditor from '$lib/components/LetterEditor.svelte';
	import { downloadLetterDocx, printLetterHtml } from '$lib/letter/export';

	let app = $state<Application | null>(null);
	let ready = $state(false);
	let notice = $state<string | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let lang = $state<'en' | 'pt'>('en');

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto('/setup/ai');
			return;
		}
		const id = page.params.id;
		app = id ? getApplication(id) : null;
		if (app?.letterLang) lang = app.letterLang;
		ready = true;
		if (!app) notice = 'Application not found.';
	});

	function persist(next: Application) {
		app = next;
		saveApplication(next);
	}

	function setFactStatus(id: string, status: CompanyFact['status']) {
		if (!app) return;
		persist({
			...app,
			companyFacts: app.companyFacts.map((f) => (f.id === id ? { ...f, status } : f))
		});
	}

	function approveAll() {
		if (!app) return;
		persist({
			...app,
			companyFacts: app.companyFacts.map((f) =>
				f.status === 'rejected' ? f : { ...f, status: 'approved' }
			),
			status: app.letterHtml ? 'generated' : 'ready_to_generate'
		});
		notice = 'Approved facts saved.';
	}

	async function generateLetter() {
		if (!app) return;
		const profile = loadProfile();
		if (!profile) {
			error = 'Import a profile first (Studio → Profile).';
			return;
		}
		if (!app.outputs.includes('letter')) {
			error = 'This application does not include a cover letter. Create one with letter selected.';
			return;
		}
		busy = true;
		error = null;
		notice = null;
		try {
			const connection = loadConnection();
			const res = await fetch('/api/generate/letter', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ application: app, profile, connection, lang })
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Generate failed.';
				return;
			}
			persist({
				...app,
				letterHtml: data.html,
				letterLang: data.lang,
				letterVia: data.via,
				status: 'generated'
			});
			notice =
				data.via === 'llm'
					? 'Letter tailored with your AI connection (facts allowlisted).'
					: 'Letter built deterministically from your profile and approved facts.';
		} catch {
			error = 'Could not reach generate endpoint.';
		} finally {
			busy = false;
		}
	}

	function onEditorChange(html: string) {
		if (!app) return;
		persist({ ...app, letterHtml: html });
	}

	async function exportDocx() {
		if (!app?.letterHtml) return;
		const safe = (app.label || 'cover-letter').replace(/[^\w\-]+/g, '_');
		await downloadLetterDocx({ html: app.letterHtml, filename: `${safe}.docx` });
	}

	function exportPdf() {
		if (!app?.letterHtml) return;
		printLetterHtml(app.letterHtml, app.label || 'Cover letter');
	}

	function remove() {
		if (!app) return;
		deleteApplication(app.id);
		goto('/app');
	}
</script>

<svelte:head>
	<title>{app?.label ?? 'Application'} — Intro</title>
</svelte:head>

{#if ready}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
		{#if !app}
			<p class="text-ink-muted">{notice}</p>
			<a href="/app" class="btn-secondary self-start no-underline">Back to studio</a>
		{:else}
			<div class="space-y-2">
				<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Application</p>
				<h1 class="font-display text-3xl font-semibold tracking-tight">{app.label}</h1>
				<p class="text-ink-muted">
					Outputs: {app.outputs.join(' · ')} · Status: {app.status} · Approved facts:
					{approvedFacts(app).length}/{app.companyFacts.length}
					{#if app.letterVia}
						· Letter via {app.letterVia}
					{/if}
				</p>
			</div>

			{#if notice}
				<p class="text-sm text-accent" role="status">{notice}</p>
			{/if}
			{#if error}
				<p class="text-sm text-danger" role="alert">{error}</p>
			{/if}

			<section class="space-y-3">
				<h2 class="font-display text-xl font-semibold">Job</h2>
				<div class="rounded-md border border-rule px-4 py-3 text-sm space-y-1">
					<p><span class="text-ink-muted">Title:</span> {app.job.jobTitle ?? '—'}</p>
					<p><span class="text-ink-muted">Company:</span> {app.job.companyName ?? '—'}</p>
					<p>
						<span class="text-ink-muted">Source:</span>
						{app.job.source}{#if app.job.url}
							·
							<a class="text-accent" href={app.job.url} target="_blank" rel="noreferrer"
								>{app.job.url}</a
							>
						{/if}
					</p>
				</div>
			</section>

			<section class="space-y-3">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="font-display text-xl font-semibold">Company facts</h2>
					<button type="button" class="btn-secondary" onclick={approveAll}>Approve all proposed</button
					>
				</div>
				<p class="text-sm text-ink-muted">
					Generation uses <strong>approved</strong> facts only (plus your profile).
				</p>
				{#if !app.companyFacts.length}
					<p class="text-sm text-ink-muted">No facts yet — letter will rely on profile + job title/company.</p>
				{:else}
					<ul class="space-y-3">
						{#each app.companyFacts as fact}
							<li class="rounded-md border border-rule px-4 py-3 space-y-2">
								<p class="text-sm text-ink">{fact.claim}</p>
								<p class="text-xs text-ink-muted">{fact.sourceType} · {fact.status}</p>
								<div class="flex flex-wrap gap-2">
									<button
										type="button"
										class="min-h-9 rounded-md px-3 text-sm {fact.status === 'approved'
											? 'bg-accent text-canvas'
											: 'border border-rule'}"
										onclick={() => setFactStatus(fact.id, 'approved')}
									>
										Approve
									</button>
									<button
										type="button"
										class="min-h-9 rounded-md px-3 text-sm {fact.status === 'rejected'
											? 'bg-danger text-canvas'
											: 'border border-rule'}"
										onclick={() => setFactStatus(fact.id, 'rejected')}
									>
										Reject
									</button>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			{#if app.outputs.includes('letter')}
				<section class="space-y-3 border-t border-rule/70 pt-8">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<h2 class="font-display text-xl font-semibold">Cover letter</h2>
						<div class="flex flex-wrap gap-2">
							<button
								type="button"
								class="min-h-9 rounded-md px-3 text-sm {lang === 'en'
									? 'bg-accent text-canvas'
									: 'border border-rule'}"
								onclick={() => (lang = 'en')}
							>
								EN
							</button>
							<button
								type="button"
								class="min-h-9 rounded-md px-3 text-sm {lang === 'pt'
									? 'bg-accent text-canvas'
									: 'border border-rule'}"
								onclick={() => (lang = 'pt')}
							>
								PT
							</button>
						</div>
					</div>

					<button type="button" class="btn-primary" disabled={busy} onclick={generateLetter}>
						{busy ? 'Generating…' : app.letterHtml ? 'Regenerate letter' : 'Generate letter'}
					</button>

					{#if app.letterHtml}
						<LetterEditor html={app.letterHtml} onChange={onEditorChange} />
						<div class="flex flex-wrap gap-3">
							<button type="button" class="btn-secondary" onclick={exportDocx}>Download DOCX</button>
							<button type="button" class="btn-secondary" onclick={exportPdf}>Print / PDF</button>
						</div>
					{/if}
				</section>
			{/if}

			{#if app.outputs.includes('cv') && !app.outputs.includes('letter')}
				<p class="text-sm text-ink-muted border-t border-rule/70 pt-6">
					CV generate lands with templates in a follow-up. Letter-only flow is available when letter
					is selected as an output.
				</p>
			{:else if app.outputs.includes('cv')}
				<p class="text-sm text-ink-muted">CV generate + templates come next.</p>
			{/if}

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<a href="/app" class="btn-secondary no-underline">Back to studio</a>
				<button type="button" class="btn-secondary text-danger" onclick={remove}>Delete</button>
			</div>
		{/if}
	</div>
{/if}
