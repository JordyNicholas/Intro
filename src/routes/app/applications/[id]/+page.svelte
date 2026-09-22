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
	import { downloadCvDocxWithHeadings, printCvHtml } from '$lib/cv/export';
	import { getTemplate, listTemplates } from '$lib/cv/templates';
	import type { CvTemplate } from '$lib/domain/template';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';

	let app = $state<Application | null>(null);
	let ready = $state(false);
	let notice = $state<string | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let busyCv = $state(false);
	let lang = $state<'en' | 'pt'>('en');
	let cvLang = $state<'en' | 'pt'>('en');
	let templates = $state<CvTemplate[]>([]);

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto('/setup/ai');
			return;
		}
		const id = page.params.id;
		app = id ? getApplication(id) : null;
		templates = listTemplates();
		if (app?.letterLang) lang = app.letterLang;
		if (app?.cvLang) cvLang = app.cvLang;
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
			status: app.letterHtml || app.cvHtml ? 'generated' : 'ready_to_generate'
		});
		notice = 'Approved facts saved.';
	}

	function setTemplate(id: string) {
		if (!app) return;
		persist({ ...app, templateId: id });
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
		if (
			app.letterHtml &&
			!confirmInterrupt('Regenerate replaces the current cover letter draft.')
		) {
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

	async function generateCv() {
		if (!app) return;
		const profile = loadProfile();
		if (!profile) {
			error = 'Import a profile first (Studio → Profile).';
			return;
		}
		if (!app.outputs.includes('cv')) {
			error = 'This application does not include a CV output.';
			return;
		}
		if (app.cvHtml && !confirmInterrupt('Regenerate replaces the current CV draft.')) {
			return;
		}
		busyCv = true;
		error = null;
		notice = null;
		try {
			const res = await fetch('/api/generate/cv', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: app,
					profile,
					templateId: app.templateId,
					lang: cvLang
				})
			});
			const data = await res.json();
			if (!data.ok) {
				error = data.message ?? 'CV generate failed.';
				return;
			}
			persist({
				...app,
				cvHtml: data.html,
				cvLang: data.lang,
				templateId: data.templateId,
				status: 'generated'
			});
			notice = `CV built from profile using ${getTemplate(data.templateId).name} (deterministic).`;
		} catch {
			error = 'Could not reach CV generate endpoint.';
		} finally {
			busyCv = false;
		}
	}

	function onLetterChange(html: string) {
		if (!app) return;
		persist({ ...app, letterHtml: html });
	}

	function onCvChange(html: string) {
		if (!app) return;
		persist({ ...app, cvHtml: html });
	}

	async function exportLetterDocx() {
		if (!app?.letterHtml) return;
		const safe = (app.label || 'cover-letter').replace(/[^\w\-]+/g, '_');
		await downloadLetterDocx({ html: app.letterHtml, filename: `${safe}.docx` });
	}

	function exportLetterPdf() {
		if (!app?.letterHtml) return;
		printLetterHtml(app.letterHtml, app.label || 'Cover letter');
	}

	async function exportCvDocx() {
		if (!app?.cvHtml) return;
		const safe = (app.label || 'cv').replace(/[^\w\-]+/g, '_');
		await downloadCvDocxWithHeadings({ html: app.cvHtml, filename: `${safe}_cv.docx` });
	}

	function exportCvPdf() {
		if (!app?.cvHtml) return;
		printCvHtml(app.cvHtml, app.label || 'CV');
	}

	function remove() {
		if (!app) return;
		if (!confirmInterrupt('Deleting this application removes its drafts and exports from this browser.')) {
			return;
		}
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
					{#if app.templateId}
						· Template {getTemplate(app.templateId).name}
					{/if}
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
								<div class="flex flex-wrap gap-3">
									<button
										type="button"
										class="min-h-9 px-1 text-sm {fact.status === 'approved'
											? 'border-0 border-b-2 border-accent text-accent'
											: 'btn-secondary'}"
										onclick={() => setFactStatus(fact.id, 'approved')}
									>
										Approve
									</button>
									<button
										type="button"
										class="min-h-9 px-1 text-sm {fact.status === 'rejected'
											? 'border-0 border-b-2 border-danger text-danger'
											: 'btn-secondary'}"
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

			{#if app.outputs.includes('cv')}
				<section class="space-y-3 border-t border-rule/70 pt-8">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<h2 class="font-display text-xl font-semibold">CV</h2>
						<div class="flex flex-wrap gap-2">
							<button
								type="button"
								class="min-h-9 rounded-md px-3 text-sm {cvLang === 'en'
									? 'bg-accent text-canvas'
									: 'border border-rule'}"
								onclick={() => (cvLang = 'en')}
							>
								EN
							</button>
							<button
								type="button"
								class="min-h-9 rounded-md px-3 text-sm {cvLang === 'pt'
									? 'bg-accent text-canvas'
									: 'border border-rule'}"
								onclick={() => (cvLang = 'pt')}
							>
								PT
							</button>
						</div>
					</div>

					<div class="space-y-2">
						<TemplatePicker
							{templates}
							selectedId={app.templateId ?? 'harvard-college'}
							onSelect={setTemplate}
							browseHref="/app/templates"
							browseLabel="Template sources"
						/>
					</div>

					<button type="button" class="btn-primary" disabled={busyCv} onclick={generateCv}>
						{busyCv ? 'Generating…' : app.cvHtml ? 'Regenerate CV' : 'Generate CV'}
					</button>

					{#if app.cvHtml}
						<LetterEditor html={app.cvHtml} onChange={onCvChange} />
						<div class="flex flex-wrap gap-3">
							<button type="button" class="btn-secondary" onclick={exportCvDocx}>Download DOCX</button>
							<button type="button" class="btn-secondary" onclick={exportCvPdf}>Print / PDF</button>
						</div>
					{/if}
				</section>
			{/if}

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
						<LetterEditor html={app.letterHtml} onChange={onLetterChange} />
						<div class="flex flex-wrap gap-3">
							<button type="button" class="btn-secondary" onclick={exportLetterDocx}
								>Download DOCX</button
							>
							<button type="button" class="btn-secondary" onclick={exportLetterPdf}
								>Print / PDF</button
							>
						</div>
					{/if}
				</section>
			{/if}

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<a href="/app" class="btn-secondary no-underline">Back to studio</a>
				<button type="button" class="btn-secondary text-danger" onclick={remove}>Delete</button>
			</div>
		{/if}
	</div>
{/if}
