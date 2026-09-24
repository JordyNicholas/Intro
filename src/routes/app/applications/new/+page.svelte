<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext, onMount } from 'svelte';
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
	import { loadStudioLang, STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.wizard);

	const STEP_META = [
		{ id: 'job' as const, key: 'job' as const },
		{ id: 'company' as const, key: 'company' as const },
		{ id: 'outputs' as const, key: 'outputs' as const }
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
				warning = data.warning ?? t.urlUsedPaste;
			} else if (String(data.via ?? '').includes('llm')) {
				warning = t.jobRefined;
			} else if (assist) {
				warning = t.jobFallback;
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
				if (incoming.length) {
					warning = via.includes('llm') ? t.factsAssist(incoming.length) : t.factsFallback;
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
		if (wizardHasProgress(snapshot()) && !confirmInterrupt(t.unfinished)) {
			return;
		}
		clearWizardDraft();
		goto(resolve('/app'));
	}
</script>

<svelte:head>
	<title>{t.title}</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight">{t.heading}</h1>
		<p class="text-ink-muted leading-relaxed">{t.lead}</p>
	</div>

	<ol class="wizard-steps" aria-label={t.stepsAria}>
		{#each STEP_META as s, i (s.id)}
			<li
				class="wizard-steps__item"
				data-active={step === s.id}
				data-done={STEP_META.findIndex((x) => x.id === step) > i}
			>
				<span class="wizard-steps__num">{i + 1}. {t[s.key]}</span>
				<span class="wizard-steps__bar" aria-hidden="true"></span>
			</li>
		{/each}
	</ol>

	{#if warning}
		<div class="status-note" role="status">
			<span class="status-note__label">{t.note}</span>
			{warning}
		</div>
	{/if}

	{#if step === 'job'}
		<div class="space-y-5 border-t border-rule/70 pt-6" aria-busy={busy}>
			{#if busy}
				<BusyBar label={t.fetchingJob} />
			{/if}
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">{t.jobUrl}</span>
				<input class="field-input" type="url" placeholder="https://…" bind:value={jobUrl} />
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">{t.jobTitle}</span>
				<input class="field-input" bind:value={manualTitle} placeholder={t.jobTitlePlaceholder} />
				<span class="block text-xs text-ink-muted">{t.jobTitleHint}</span>
			</label>
			<label class="block space-y-1.5">
				<span class="text-sm font-medium">{t.jobPaste}</span>
				<textarea
					class="field-input min-h-40 py-3"
					placeholder={t.jobPastePlaceholder}
					bind:value={jobPaste}></textarea>
			</label>
			<label class="flex items-start gap-3 text-sm text-ink">
				<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
				<span>
					{t.assistJob}
					<span class="block text-ink-muted">
						{#if canAssist}
							{t.assistJobOn}
						{:else}
							{t.assistOff}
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
					{busy ? t.fetching : copy.continue}
				</button>
				<button type="button" class="btn-outline" onclick={cancelWizard}>{copy.cancel}</button>
				{#if busy && stepSlow}
					<button type="button" class="btn-outline" onclick={cancelStep}>{t.stopFetch}</button>
				{/if}
			</div>
			{#if error}
				<p id="wizard-action-error" tabindex="-1" class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">{copy.issue}</span>
					{error}
				</p>
			{/if}
		</div>
	{:else if step === 'company'}
		<div class="space-y-5" aria-busy={busy}>
			{#if busy}
				<BusyBar label={t.researching} />
			{/if}
			{#if job}
				<div class="space-y-3 border-y border-rule/70 py-3 text-sm">
					<label class="block space-y-1.5">
						<span class="text-sm font-medium">{t.jobTitle}</span>
						<input
							class="field-input"
							bind:value={manualTitle}
							oninput={() => {
								if (job) job = { ...job, jobTitle: manualTitle.trim() || undefined };
							}}
						/>
					</label>
					<p class="text-ink-muted">{job.companyName ?? t.companyTbd}</p>
				</div>
			{/if}
			<div class="space-y-5">
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">{t.companySite}</span>
					<input
						class="field-input"
						type="url"
						placeholder="https://company.com"
						bind:value={companyWebsite}
					/>
				</label>
				<label class="block space-y-1.5">
					<span class="text-sm font-medium">{t.notes}</span>
					<textarea
						class="field-input min-h-28 py-3"
						placeholder={t.notesPlaceholder}
						bind:value={companyNotes}></textarea>
				</label>
				<label class="flex items-start gap-3 text-sm text-ink">
					<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
					<span>
						{t.assistFacts}
						<span class="block text-ink-muted">
							{#if canAssist}
								{t.assistFactsOn}
							{:else}
								{t.assistFactsOff}
							{/if}
						</span>
					</span>
				</label>
				<div class="flex flex-wrap gap-3">
					<button type="button" class="btn-secondary" onclick={() => (step = 'job')}
						>{copy.back}</button
					>
					<button type="button" class="btn-secondary" disabled={busy} onclick={skipCompany}>
						{t.skip}
					</button>
					<button
						type="button"
						class="btn-primary"
						bind:this={actionButton}
						disabled={busy}
						onclick={researchCompany}
					>
						{busy ? t.researchingBtn : t.gather}
					</button>
					{#if busy && stepSlow}
						<button type="button" class="btn-outline" onclick={cancelStep}>{t.stopResearch}</button>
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
						<span class="status-note__label">{copy.issue}</span>
						{error}
					</p>
				{/if}
			</div>
		</div>
	{:else}
		<div class="space-y-6">
			<p class="text-sm text-ink-muted">{t.proposed(facts.length)}</p>

			<div class="space-y-2">
				<p class="text-sm font-medium text-ink">{t.appLang}</p>
				<p class="text-xs text-ink-muted">{t.appLangHint}</p>
				<div class="flex flex-wrap gap-2">
					<button
						type="button"
						class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
						aria-pressed={lang === 'en'}
						onclick={() => setLang('en')}
					>
						{t.english}
					</button>
					<button
						type="button"
						class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
						aria-pressed={lang === 'pt'}
						onclick={() => setLang('pt')}
					>
						{t.portuguese}
					</button>
				</div>
			</div>

			<div class="flex flex-wrap gap-3">
				{#each [{ id: 'letter' as const, label: t.coverLetter }, { id: 'cv' as const, label: t.cv }] as opt (opt.id)}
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
						browseLabel={t.browseTemplates}
					/>
				</div>
			{/if}

			<div class="flex flex-wrap gap-3">
				<button type="button" class="btn-secondary" onclick={() => (step = 'company')}
					>{copy.back}</button
				>
				<button type="button" class="btn-primary" bind:this={actionButton} onclick={create}>
					{t.create}
				</button>
			</div>
			{#if error}
				<p id="wizard-action-error" tabindex="-1" class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">{copy.issue}</span>
					{error}
				</p>
			{/if}
		</div>
	{/if}
</div>
