<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import {
		createApplication,
		type ApplicationOutput,
		type CompanyFact,
		type JobTarget
	} from '$lib/domain/application';
	import { saveApplication } from '$lib/job/store';
	import { loadProfile } from '$lib/profile/store';
	import { loadConnection } from '$lib/ai/connection-store';
	import { listTemplates, loadPreferredTemplateId } from '$lib/cv/templates';
	import type { CvTemplate } from '$lib/domain/template';

	let step = $state<'job' | 'company' | 'outputs'>('job');
	let jobUrl = $state('');
	let jobPaste = $state('');
	let companyWebsite = $state('');
	let companyNotes = $state('');
	let job = $state<JobTarget | null>(null);
	let facts = $state<CompanyFact[]>([]);
	let outputs = $state<ApplicationOutput[]>(['letter']);
	let templates = $state<CvTemplate[]>([]);
	let templateId = $state('harvard-college');
	let busy = $state(false);
	let error = $state<string | null>(null);
	let warning = $state<string | null>(null);

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) goto('/setup/ai');
		templates = listTemplates();
		templateId = loadPreferredTemplateId();
	});

	function toggleOutput(o: ApplicationOutput) {
		if (outputs.includes(o)) {
			if (outputs.length === 1) return;
			outputs = outputs.filter((x) => x !== o);
		} else {
			outputs = [...outputs, o];
		}
	}

	async function ingestJob() {
		busy = true;
		error = null;
		warning = null;
		try {
			const res = await fetch('/api/job/ingest', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					url: jobUrl.trim() || undefined,
					text: jobPaste.trim() || undefined
				})
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'Job ingest failed.';
				return;
			}
			job = data.job as JobTarget;
			facts = data.facts as CompanyFact[];
			if (data.warning) warning = String(data.warning);
			if (data.via === 'paste_fallback') {
				warning = data.warning ?? 'URL failed — used pasted description.';
			}
			step = 'company';
		} catch {
			error = 'Could not reach job ingest.';
		} finally {
			busy = false;
		}
	}

	async function researchCompany() {
		if (!companyWebsite.trim() && !companyNotes.trim()) {
			step = 'outputs';
			return;
		}
		busy = true;
		error = null;
		try {
			const res = await fetch('/api/company/research', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					website: companyWebsite.trim() || undefined,
					notes: companyNotes.trim() || undefined
				})
			});
			const data = await res.json();
			if (!data.ok && data.code !== 'no_facts') {
				error = data.message ?? 'Company research failed.';
				return;
			}
			if (data.ok && Array.isArray(data.facts)) {
				facts = [...facts, ...(data.facts as CompanyFact[])];
			}
			if (data.warnings?.length) warning = data.warnings.join(' ');
			step = 'outputs';
		} catch {
			error = 'Could not reach company research.';
		} finally {
			busy = false;
		}
	}

	function skipCompany() {
		step = 'outputs';
	}

	function create() {
		if (!job) return;
		const profile = loadProfile();
		const app = createApplication({
			job,
			outputs,
			profileId: profile?.id,
			templateId: outputs.includes('cv') ? templateId : undefined,
			companyWebsite: companyWebsite.trim() || undefined,
			companyNotes: companyNotes.trim() || undefined,
			companyFacts: facts
		});
		saveApplication(app);
		goto(`/app/applications/${app.id}`);
	}
</script>

<svelte:head>
	<title>New application — Intro</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">New application</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight">Target the job</h1>
		<p class="text-ink-muted leading-relaxed">
			URL first; paste is the fallback when the board blocks fetch. Then optional company research —
			facts stay <em>proposed</em> until you approve them.
		</p>
	</div>

	<ol class="flex flex-wrap gap-2" aria-label="Steps">
		{#each ['job', 'company', 'outputs'] as s, i}
			<li
				class="h-1.5 w-10 rounded-full {['job', 'company', 'outputs'].indexOf(step) >= i
					? 'bg-accent'
					: 'bg-rule'}"
			></li>
		{/each}
	</ol>

	{#if error}
		<p class="text-sm text-danger" role="alert">{error}</p>
	{/if}
	{#if warning}
		<p class="text-sm text-ink-muted" role="status">{warning}</p>
	{/if}

	{#if step === 'job'}
		<div class="space-y-4 rounded-md border border-rule bg-surface px-4 py-5">
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Job post URL</span>
				<input class="field-input" type="url" placeholder="https://…" bind:value={jobUrl} />
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Job description (paste fallback)</span>
				<textarea
					class="field-input min-h-40 py-3"
					placeholder="Paste the full posting if the URL fails or as the primary source…"
					bind:value={jobPaste}
				></textarea>
			</label>
			<div class="flex flex-wrap gap-3">
				<button
					type="button"
					class="btn-primary"
					disabled={busy || (!jobUrl.trim() && jobPaste.trim().length < 40)}
					onclick={ingestJob}
				>
					{busy ? 'Fetching…' : 'Continue'}
				</button>
				<a href="/app" class="btn-secondary no-underline">Cancel</a>
			</div>
		</div>
	{:else if step === 'company'}
		<div class="space-y-4">
			{#if job}
				<div class="rounded-md border border-rule px-4 py-3 text-sm">
					<p class="font-semibold text-ink">{job.jobTitle ?? 'Role TBD'}</p>
					<p class="text-ink-muted">{job.companyName ?? 'Company TBD'}</p>
				</div>
			{/if}
			<div class="space-y-4 rounded-md border border-rule bg-surface px-4 py-5">
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">Company website (optional)</span>
					<input
						class="field-input"
						type="url"
						placeholder="https://company.com"
						bind:value={companyWebsite}
					/>
				</label>
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">Your notes about the company (optional)</span>
					<textarea
						class="field-input min-h-28 py-3"
						placeholder="Why this company, product one-liner, anything you already know…"
						bind:value={companyNotes}
					></textarea>
				</label>
				<div class="flex flex-wrap gap-3">
					<button type="button" class="btn-secondary" onclick={() => (step = 'job')}>Back</button>
					<button type="button" class="btn-secondary" disabled={busy} onclick={skipCompany}>
						Skip research
					</button>
					<button type="button" class="btn-primary" disabled={busy} onclick={researchCompany}>
						{busy ? 'Researching…' : 'Gather facts'}
					</button>
				</div>
			</div>
		</div>
	{:else}
		<div class="space-y-4">
			<p class="text-sm text-ink-muted">
				{facts.length} proposed fact{facts.length === 1 ? '' : 's'} will be reviewable on the next
				screen. Choose outputs and (for CV) a template.
			</p>
			<div class="flex flex-wrap gap-3">
				{#each [
					{ id: 'letter' as const, label: 'Cover letter' },
					{ id: 'cv' as const, label: 'CV' }
				] as opt}
					<button
						type="button"
						class="min-h-11 rounded-md px-4 text-sm font-medium {outputs.includes(opt.id)
							? 'bg-accent text-canvas'
							: 'border border-rule bg-surface'}"
						onclick={() => toggleOutput(opt.id)}
					>
						{opt.label}
					</button>
				{/each}
			</div>

			{#if outputs.includes('cv')}
				<div class="space-y-2 rounded-md border border-rule bg-surface px-4 py-4">
					<p class="text-sm font-medium">CV template</p>
					<div class="flex flex-wrap gap-2">
						{#each templates as tpl}
							<button
								type="button"
								class="min-h-9 rounded-md px-3 text-sm {templateId === tpl.id
									? 'bg-accent text-canvas'
									: 'border border-rule'}"
								onclick={() => (templateId = tpl.id)}
							>
								{tpl.name}
							</button>
						{/each}
					</div>
					<p class="text-xs text-ink-muted">
						<a href="/app/templates" class="text-accent">Browse templates</a> for sources and blank
						builder.
					</p>
				</div>
			{/if}

			<div class="flex flex-wrap gap-3">
				<button type="button" class="btn-secondary" onclick={() => (step = 'company')}>Back</button>
				<button type="button" class="btn-primary" onclick={create}>Create application</button>
			</div>
		</div>
	{/if}
</div>
