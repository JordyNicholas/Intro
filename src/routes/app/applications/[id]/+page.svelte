<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Application, CompanyFact } from '$lib/domain/application';
	import { approvedFacts } from '$lib/domain/application';
	import { deleteApplication, getApplication, saveApplication } from '$lib/job/store';
	import { loadConnection } from '$lib/ai/connection-store';

	let app = $state<Application | null>(null);
	let ready = $state(false);
	let notice = $state<string | null>(null);

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto('/setup/ai');
			return;
		}
		const id = page.params.id;
		app = id ? getApplication(id) : null;
		ready = true;
		if (!app) {
			notice = 'Application not found.';
		}
	});

	function setFactStatus(id: string, status: CompanyFact['status']) {
		if (!app) return;
		app = {
			...app,
			companyFacts: app.companyFacts.map((f) => (f.id === id ? { ...f, status } : f))
		};
		saveApplication(app);
	}

	function approveAll() {
		if (!app) return;
		app = {
			...app,
			companyFacts: app.companyFacts.map((f) =>
				f.status === 'rejected' ? f : { ...f, status: 'approved' }
			),
			status: 'ready_to_generate'
		};
		saveApplication(app);
		notice = 'Approved facts saved. Generate comes next.';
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
				</p>
			</div>

			{#if notice}
				<p class="text-sm text-accent" role="status">{notice}</p>
			{/if}

			<section class="space-y-3">
				<h2 class="font-display text-xl font-semibold">Job</h2>
				<div class="rounded-md border border-rule px-4 py-3 text-sm space-y-1">
					<p><span class="text-ink-muted">Title:</span> {app.job.jobTitle ?? '—'}</p>
					<p><span class="text-ink-muted">Company:</span> {app.job.companyName ?? '—'}</p>
					<p><span class="text-ink-muted">Source:</span> {app.job.source}{#if app.job.url}
							· <a class="text-accent" href={app.job.url} target="_blank" rel="noreferrer">{app.job.url}</a>
						{/if}</p>
					{#if app.job.keywords.length}
						<p class="text-ink-muted">Keywords: {app.job.keywords.slice(0, 8).join(', ')}</p>
					{/if}
				</div>
				<details class="text-sm">
					<summary class="cursor-pointer text-accent">Job text</summary>
					<pre class="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-rule bg-surface p-3 text-ink-muted">{app.job.rawText}</pre>
				</details>
			</section>

			<section class="space-y-3">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<h2 class="font-display text-xl font-semibold">Company facts</h2>
					<button type="button" class="btn-secondary" onclick={approveAll}>Approve all proposed</button>
				</div>
				<p class="text-sm text-ink-muted">
					Generation (next) may only use <strong>approved</strong> facts. Reject anything you cannot
					verify.
				</p>
				{#if !app.companyFacts.length}
					<p class="text-sm text-ink-muted">No facts yet — you can still generate from the job text alone later.</p>
				{:else}
					<ul class="space-y-3">
						{#each app.companyFacts as fact}
							<li class="rounded-md border border-rule px-4 py-3 space-y-2">
								<p class="text-sm text-ink">{fact.claim}</p>
								<p class="text-xs text-ink-muted">
									{fact.sourceType}{#if fact.sourceUrl}
										· <a href={fact.sourceUrl} class="text-accent" target="_blank" rel="noreferrer">source</a>
									{/if}
									· {fact.status}
								</p>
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
									<button
										type="button"
										class="min-h-9 rounded-md border border-rule px-3 text-sm"
										onclick={() => setFactStatus(fact.id, 'proposed')}
									>
										Reset
									</button>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<a href="/app" class="btn-secondary no-underline">Back to studio</a>
				<button type="button" class="btn-secondary" disabled title="Generate lands next">
					Generate (soon)
				</button>
				<button type="button" class="btn-secondary text-danger" onclick={remove}>Delete</button>
			</div>
		{/if}
	</div>
{/if}
