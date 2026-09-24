<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		createApplication,
		type ApplicationLang,
		type ApplicationOutput,
		type CompanyFact,
		type JobTarget
	} from '$lib/domain/application';
	import { saveApplication } from '$lib/job/store';
	import {
		clearWizardDraft,
		loadWizardDraft,
		saveWizardDraft,
		type WizardDraft
	} from '$lib/job/wizard-draft';
	import { loadProfile } from '$lib/profile/store';
	import { profileLooksReady } from '$lib/profile/merge';
	import { loadConnection, connectionMissingApiKey } from '$lib/ai/connection-store';
	import {
		getTemplate,
		listTemplates,
		loadPreferredTemplateId,
		savePreferredTemplateId
	} from '$lib/cv/templates';
	import {
		DEFAULT_LETTER_TEMPLATE_ID,
		getLetterTemplate,
		listLetterTemplates,
		loadPreferredLetterTemplateId,
		savePreferredLetterTemplateId
	} from '$lib/letter/templates';
	import type { CvTemplate } from '$lib/domain/template';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import LetterTemplatePicker from '$lib/components/letter/LetterTemplatePicker.svelte';
	import { confirmInterrupt, wizardHasProgress } from '$lib/ux/confirm-interrupt';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import { loadStudioLang } from '$lib/ux/studio-lang';

	const STEP_META = [
		{ id: 'job' as const, label: 'Job' },
		{ id: 'company' as const, label: 'Company' },
		{ id: 'outputs' as const, label: 'Outputs' }
	];

	let step = $state<'job' | 'company' | 'outputs'>('job');
	let jobUrl = $state('');
	let jobPaste = $state('');
	let manualTitle = $state('');
	let companyWebsite = $state('');
	let companyNotes = $state('');
	let job = $state<JobTarget | null>(null);
	let facts = $state<CompanyFact[]>([]);
	let outputs = $state<ApplicationOutput[]>(['letter']);
	let templates = $state<CvTemplate[]>([]);
	let letterTemplates = $state<LetterTemplate[]>([]);
	let templateId = $state('harvard-college');
	let assist = $state(false);
	let canAssist = $state(false);
	let letterTemplateId = $state(DEFAULT_LETTER_TEMPLATE_ID);
	/** Whole-application language — applies to briefing + CV + letter. */
	let lang = $state<ApplicationLang>('en');
	/** Once the user picks EN/PT, template changes only suggest, never overwrite. */
	let langTouched = $state(false);
	let busy = $state(false);
	let stepSlow = $state(false);
	let stepWait: ReturnType<typeof openWait> | null = null;
	let error = $state<string | null>(null);
	let warning = $state<string | null>(null);
	let actionButton = $state<HTMLButtonElement | null>(null);
	let hydrated = $state(false);

	function suggestLangFromModels(
		cvId: string,
		letterId: string,
		outs: ApplicationOutput[]
	): ApplicationLang {
		const cvPt = outs.includes('cv') && (getTemplate(cvId).defaultLang ?? 'en') === 'pt';
		const letterPt =
			outs.includes('letter') && (getLetterTemplate(letterId).defaultLang ?? 'en') === 'pt';
		// BR / PT models win; otherwise use studio preference (GQ-L6).
		if (cvPt || letterPt) return 'pt';
		return loadStudioLang();
	}

	function snapshot(): Omit<WizardDraft, 'updatedAt'> {
		return {
			step,
			jobUrl,
			jobPaste,
			jobTitle: manualTitle,
			companyWebsite,
			companyNotes,
			job,
			facts,
			outputs,
			templateId,
			letterTemplateId,
			lang
		};
	}

	function persistDraft() {
		if (!browser || !hydrated) return;
		saveWizardDraft(snapshot());
	}

	function applyDraft(draft: WizardDraft) {
		step = draft.step;
		jobUrl = draft.jobUrl;
		jobPaste = draft.jobPaste;
		manualTitle = draft.jobTitle ?? draft.job?.jobTitle ?? '';
		companyWebsite = draft.companyWebsite;
		companyNotes = draft.companyNotes;
		job = draft.job;
		facts = draft.facts;
		outputs = draft.outputs.length ? draft.outputs : ['letter'];
		templateId = draft.templateId;
		letterTemplateId = draft.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID;
		if (draft.lang === 'en' || draft.lang === 'pt') {
			lang = draft.lang;
			langTouched = true;
		}
	}

	onMount(() => {
		const connection = loadConnection();
		if (!connection) {
			goto(resolve('/setup/ai'));
			return;
		}
		canAssist = connection.status === 'ready' && !connectionMissingApiKey(connection);
		if (!profileLooksReady(loadProfile())) {
			goto(resolve('/app/profile?return=/app/applications/new'));
			return;
		}
		templates = listTemplates();
		letterTemplates = listLetterTemplates();
		const draft = loadWizardDraft();
		if (draft) {
			applyDraft(draft);
			const preferred = loadPreferredTemplateId();
			if (preferred) templateId = preferred;
			letterTemplateId = loadPreferredLetterTemplateId();
		} else {
			templateId = loadPreferredTemplateId();
			letterTemplateId = loadPreferredLetterTemplateId();
			lang = suggestLangFromModels(templateId, letterTemplateId, outputs);
		}
		hydrated = true;

		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (wizardHasProgress(snapshot())) {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => window.removeEventListener('beforeunload', onBeforeUnload);
	});

	$effect(() => {
		if (!hydrated) return;
		void step;
		void jobUrl;
		void jobPaste;
		void manualTitle;
		void companyWebsite;
		void companyNotes;
		void job;
		void facts;
		void outputs;
		void templateId;
		void letterTemplateId;
		void lang;
		persistDraft();
	});

	function toggleOutput(o: ApplicationOutput) {
		if (outputs.includes(o)) {
			if (outputs.length === 1) return;
			outputs = outputs.filter((x) => x !== o);
		} else {
			outputs = [...outputs, o];
		}
		if (!langTouched) {
			lang = suggestLangFromModels(templateId, letterTemplateId, outputs);
		}
	}

	function selectTemplate(id: string) {
		templateId = id;
		savePreferredTemplateId(id);
		if (!langTouched) {
			lang = suggestLangFromModels(id, letterTemplateId, outputs);
		}
	}

	function selectLetterTemplate(id: string) {
		letterTemplateId = id;
		savePreferredLetterTemplateId(id);
		if (!langTouched) {
			lang = suggestLangFromModels(templateId, id, outputs);
		}
	}

	function setLang(next: ApplicationLang) {
		lang = next;
		langTouched = true;
	}

	function beginStep(): AbortSignal {
		stepWait?.finish();
		stepWait = openWait((slow) => {
			stepSlow = slow;
		});
		return stepWait.signal;
	}

	function endStep() {
		stepWait?.finish();
		stepWait = null;
	}

	function cancelStep() {
		stepWait?.cancel();
	}

	function fail(message: string) {
		error = message;
		queueMicrotask(() => document.getElementById('wizard-action-error')?.focus());
	}

	function dismissError() {
		if (!error) return;
		error = null;
		const button = actionButton;
		queueMicrotask(() => {
			if (button?.isConnected) button.focus();
		});
	}

	async function ingestJob() {
		busy = true;
		dismissError();
		warning = null;
		const signal = beginStep();
		try {
			const res = await fetch('/api/job/ingest', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					url: jobUrl.trim() || undefined,
					text: jobPaste.trim() || undefined,
					jobTitle: manualTitle.trim() || undefined,
					assist,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (!data.ok) {
				fail(data.message ?? 'Job ingest failed.');
				return;
			}
			job = data.job as JobTarget;
			if (job.jobTitle) manualTitle = job.jobTitle;
			facts = data.facts as CompanyFact[];
			if (data.warning) warning = String(data.warning);
			if (String(data.via ?? '').includes('paste_fallback')) {
				warning = data.warning ?? 'URL failed — used pasted description.';
			} else if (String(data.via ?? '').includes('llm')) {
				warning = 'Job extract refined with AI assist (grounded claims only).';
			} else if (assist) {
				warning = 'AI assist unavailable or fell back — used deterministic job extract.';
			} else {
				warning = data.warning ? String(data.warning) : null;
			}
			step = 'company';
		} catch (err) {
			if (!isAbortError(err)) fail('Could not reach job ingest.');
		} finally {
			endStep();
			busy = false;
		}
	}

	async function researchCompany() {
		if (!companyWebsite.trim() && !companyNotes.trim()) {
			step = 'outputs';
			return;
		}
		busy = true;
		dismissError();
		const signal = beginStep();
		try {
			const res = await fetch('/api/company/research', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					website: companyWebsite.trim() || undefined,
					notes: companyNotes.trim() || undefined,
					assist,
					connection: assist ? loadConnection() : null,
					jobCompanyName: job?.companyName
				})
			});
			const data = await res.json();
			if (!data.ok && data.code !== 'no_facts') {
				fail(data.message ?? 'Company research failed.');
				return;
			}
			if (data.ok && Array.isArray(data.facts)) {
				const incoming = data.facts as CompanyFact[];
				facts = [...facts, ...incoming];
				const via = String(data.via ?? '');
				if (via.includes('llm')) {
					warning = `Company research used AI assist (${incoming.length} new proposed fact${incoming.length === 1 ? '' : 's'}).`;
				} else if (incoming.length) {
					warning = assist
						? `Company research fell back to deterministic extract (${incoming.length} fact${incoming.length === 1 ? '' : 's'}).`
						: `Company research added ${incoming.length} proposed fact${incoming.length === 1 ? '' : 's'}.`;
				}
			}
			if (data.warnings?.length) warning = data.warnings.join(' ');
			step = 'outputs';
		} catch (err) {
			if (!isAbortError(err)) fail('Could not reach company research.');
		} finally {
			endStep();
			busy = false;
		}
	}

	function skipCompany() {
		step = 'outputs';
	}

	function create() {
		if (!job) return;
		if (manualTitle.trim()) job = { ...job, jobTitle: manualTitle.trim() };
		const profile = loadProfile();
		const app = createApplication({
			job,
			outputs,
			profileId: profile?.id,
			templateId: outputs.includes('cv') ? templateId : undefined,
			letterTemplateId: outputs.includes('letter') ? letterTemplateId : undefined,
			companyWebsite: companyWebsite.trim() || undefined,
			companyNotes: companyNotes.trim() || undefined,
			companyFacts: facts,
			lang
		});
		saveApplication(app);
		clearWizardDraft();
		goto(resolve(`/app/applications/${app.id}#facts`));
	}

	function cancelWizard() {
		if (
			wizardHasProgress(snapshot()) &&
			!confirmInterrupt('This application draft is not finished.')
		) {
			return;
		}
		clearWizardDraft();
		goto(resolve('/app'));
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

	<ol class="wizard-steps" aria-label="Steps">
		{#each STEP_META as s, i (s.id)}
			<li
				class="wizard-steps__item"
				data-active={step === s.id}
				data-done={STEP_META.findIndex((x) => x.id === step) > i}
			>
				<span class="wizard-steps__num">{i + 1}. {s.label}</span>
				<span class="wizard-steps__bar" aria-hidden="true"></span>
			</li>
		{/each}
	</ol>

	{#if warning}
		<div class="status-note" role="status">
			<span class="status-note__label">Note</span>
			{warning}
		</div>
	{/if}

	{#if step === 'job'}
		<div class="space-y-5 border-t border-rule/70 pt-6" aria-busy={busy}>
			{#if busy}
				<BusyBar label="Fetching the job…" />
			{/if}
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Job post URL</span>
				<input class="field-input" type="url" placeholder="https://…" bind:value={jobUrl} />
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Job title</span>
				<input
					class="field-input"
					bind:value={manualTitle}
					placeholder="Role you are applying for"
				/>
				<span class="block text-xs text-ink-muted">
					A fetched posting does not lock the job title.
				</span>
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">Job description (paste fallback)</span>
				<textarea
					class="field-input min-h-40 py-3"
					placeholder="Paste the full posting if the URL fails or as the primary source…"
					bind:value={jobPaste}></textarea>
			</label>
			<label class="flex items-start gap-3 text-sm text-ink">
				<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
				<span>
					Use AI to refine job extract
					<span class="block text-ink-muted">
						{#if canAssist}
							Assist is <strong>on</strong> for this wizard when checked — including company research
							next. Still starts from deterministic parse; LLM only keeps grounded claims.
						{:else}
							Needs a ready AI connection (not Manual). Opt-in stays off until you connect.
						{/if}
					</span>
				</span>
			</label>
			<div class="flex flex-wrap gap-3">
				<button
					type="button"
					class="btn-primary"
					bind:this={actionButton}
					disabled={busy || (!jobUrl.trim() && jobPaste.trim().length < 40)}
					onclick={ingestJob}
				>
					{busy ? 'Fetching…' : 'Continue'}
				</button>
				<button type="button" class="btn-outline" onclick={cancelWizard}>Cancel</button>
				{#if busy && stepSlow}
					<button type="button" class="btn-outline" onclick={cancelStep}>Stop fetch</button>
				{/if}
			</div>
			{#if error}
				<p id="wizard-action-error" tabindex="-1" class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">Issue</span>
					{error}
				</p>
			{/if}
		</div>
	{:else if step === 'company'}
		<div class="space-y-5" aria-busy={busy}>
			{#if busy}
				<BusyBar label="Researching the company…" />
			{/if}
			{#if job}
				<div class="space-y-3 border-y border-rule/70 py-3 text-sm">
					<label class="block space-y-1.5">
						<span class="text-sm font-medium">Job title</span>
						<input
							class="field-input"
							bind:value={manualTitle}
							oninput={() => {
								if (job) job = { ...job, jobTitle: manualTitle.trim() || undefined };
							}}
						/>
					</label>
					<p class="text-ink-muted">{job.companyName ?? 'Company TBD'}</p>
				</div>
			{/if}
			<div class="space-y-5">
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
						bind:value={companyNotes}></textarea>
				</label>
				<label class="flex items-start gap-3 text-sm text-ink">
					<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
					<span>
						Use AI to refine company facts
						<span class="block text-ink-muted">
							{#if canAssist}
								Same assist setting as the job step. Heuristic facts first; LLM only adds grounded
								claims.
							{:else}
								Needs a ready AI connection (not Manual).
							{/if}
						</span>
					</span>
				</label>
				<div class="flex flex-wrap gap-3">
					<button type="button" class="btn-secondary" onclick={() => (step = 'job')}>Back</button>
					<button type="button" class="btn-secondary" disabled={busy} onclick={skipCompany}>
						Skip research
					</button>
					<button
						type="button"
						class="btn-primary"
						bind:this={actionButton}
						disabled={busy}
						onclick={researchCompany}
					>
						{busy ? 'Researching…' : 'Gather facts'}
					</button>
					{#if busy && stepSlow}
						<button type="button" class="btn-outline" onclick={cancelStep}>Stop research</button>
					{/if}
				</div>
				{#if error}
					<p
						id="wizard-action-error"
						tabindex="-1"
						class="status-note"
						data-tone="fail"
						role="alert"
					>
						<span class="status-note__label">Issue</span>
						{error}
					</p>
				{/if}
			</div>
		</div>
	{:else}
		<div class="space-y-6">
			<p class="text-sm text-ink-muted">
				{facts.length} proposed fact{facts.length === 1 ? '' : 's'} stay proposed until you approve or
				reject each claim. Create opens that review. Choose language, outputs, and models. Language applies
				to the whole application.
			</p>

			<div class="space-y-2">
				<p class="text-sm font-medium text-ink">Application language</p>
				<p class="text-xs text-ink-muted">
					One language for company briefing, CV, and cover letter. Suggested from BR models when you
					have not chosen yet.
				</p>
				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
						aria-pressed={lang === 'en'}
						onclick={() => setLang('en')}
					>
						English
					</button>
					<button
						type="button"
						class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
						aria-pressed={lang === 'pt'}
						onclick={() => setLang('pt')}
					>
						Português
					</button>
				</div>
			</div>

			<div class="flex flex-wrap gap-3">
				{#each [{ id: 'letter' as const, label: 'Cover letter' }, { id: 'cv' as const, label: 'CV' }] as opt (opt.id)}
					<button
						type="button"
						class={outputs.includes(opt.id) ? 'chip-btn-active px-4' : 'chip-btn px-4'}
						onclick={() => toggleOutput(opt.id)}
					>
						{opt.label}
					</button>
				{/each}
			</div>

			{#if outputs.includes('letter')}
				<div class="border-t border-rule/70 pt-5">
					<LetterTemplatePicker
						templates={letterTemplates}
						selectedId={letterTemplateId}
						onSelect={selectLetterTemplate}
					/>
				</div>
			{/if}

			{#if outputs.includes('cv')}
				<div class="border-t border-rule/70 pt-5">
					<TemplatePicker
						{templates}
						selectedId={templateId}
						onSelect={selectTemplate}
						browseHref="/app/templates?return=/app/applications/new"
						browseLabel="Browse templates"
					/>
				</div>
			{/if}

			<div class="flex flex-wrap gap-3">
				<button type="button" class="btn-secondary" onclick={() => (step = 'company')}>Back</button>
				<button type="button" class="btn-primary" bind:this={actionButton} onclick={create}>
					Create application
				</button>
			</div>
			{#if error}
				<p id="wizard-action-error" tabindex="-1" class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">Issue</span>
					{error}
				</p>
			{/if}
		</div>
	{/if}
</div>
