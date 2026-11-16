<script lang="ts">
	import { getContext } from 'svelte';
	import type {
		ApplicationLang,
		ApplicationOutput,
		CompanyFact,
		JobTarget
	} from '$lib/domain/application';
	import type { CvTemplate } from '$lib/domain/template';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import LetterTemplatePicker from '$lib/components/letter/LetterTemplatePicker.svelte';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import Dialog from '$lib/components/ui/Dialog.svelte';
	import Field from '$lib/components/ui/Field.svelte';
	import Stepper from '$lib/components/ui/Stepper.svelte';
	import { wizardHasProgress } from '$lib/ux/confirm-interrupt';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { M3_MOTION_DURATION_MS } from '$lib/ux/m3-motion';
	import { prefersReducedMotion } from '$lib/ux/motion';
	import { wizardAxisDirection, type AxisDirection } from '$lib/ux/view-transition';
	import {
		canMoveWizardStepFocus,
		createRestoreLatch,
		shouldFocusWizardStepHeading
	} from '$lib/ux/wizard-step-focus';
	import {
		WIZARD_FIELD,
		firstJobPendingId,
		firstOutputsPendingId,
		focusWizardPending,
		type WizardStepId
	} from '$lib/ux/wizard-validate';

	let {
		step = $bindable(),
		jobUrl = $bindable(),
		jobPaste = $bindable(),
		manualTitle = $bindable(),
		companyWebsite = $bindable(),
		companyNotes = $bindable(),
		job = $bindable(),
		facts,
		outputs = $bindable(),
		templates,
		letterTemplates,
		templateId,
		letterTemplateId,
		lang = $bindable(),
		assist = $bindable(),
		canAssist,
		busy,
		stepSlow,
		error,
		warning,
		actionButton = $bindable(null),
		ingestJob,
		researchCompany,
		skipCompany,
		create,
		cancelStep,
		leave,
		toggleOutput,
		selectTemplate,
		selectLetterTemplate,
		setLang,
		restoring = false
	}: {
		step: WizardStepId;
		jobUrl: string;
		jobPaste: string;
		manualTitle: string;
		companyWebsite: string;
		companyNotes: string;
		job: JobTarget | null;
		facts: CompanyFact[];
		outputs: ApplicationOutput[];
		templates: CvTemplate[];
		letterTemplates: LetterTemplate[];
		templateId: string;
		letterTemplateId: string;
		lang: ApplicationLang;
		assist: boolean;
		canAssist: boolean;
		busy: boolean;
		stepSlow: boolean;
		error: string | null;
		warning: string | null;
		actionButton?: HTMLButtonElement | null;
		ingestJob: () => void;
		researchCompany: () => void;
		skipCompany: () => void;
		create: () => void;
		cancelStep: () => void;
		leave: () => void;
		toggleOutput: (o: ApplicationOutput) => void;
		selectTemplate: (id: string) => void;
		selectLetterTemplate: (id: string) => void;
		setLang: (next: ApplicationLang) => void;
		/** True while the parent is applying a persisted draft — do not focus the step heading. */
		restoring?: boolean;
	} = $props();

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.wizard);
	const steps = $derived([
		{ id: 'job' as const, label: t.job },
		{ id: 'company' as const, label: t.company },
		{ id: 'outputs' as const, label: t.outputs }
	]);

	let fieldError = $state<string | null>(null);
	let leaveOpen = $state(false);
	let leaveButton = $state<HTMLButtonElement | null>(null);

	function clearFieldError() {
		fieldError = null;
	}

	function goNextJob() {
		const pending = firstJobPendingId(jobUrl, jobPaste);
		if (pending) {
			fieldError = t.jobNeedSource;
			focusWizardPending(pending);
			return;
		}
		clearFieldError();
		ingestJob();
	}

	function goCreate() {
		const pending = firstOutputsPendingId(outputs);
		if (pending) {
			fieldError = t.outputsNeedOne;
			focusWizardPending(pending);
			return;
		}
		clearFieldError();
		create();
	}

	function requestLeave() {
		if (
			wizardHasProgress({
				step,
				jobUrl,
				jobPaste,
				job,
				facts,
				companyWebsite,
				companyNotes
			})
		) {
			leaveOpen = true;
			return;
		}
		leave();
	}

	function goJob() {
		step = 'job';
	}

	function goCompany() {
		step = 'company';
	}

	const stepLabel = $derived(steps.find((s) => s.id === step)?.label ?? '');
	let axisDir = $state<AxisDirection>('none');
	let previousStep: WizardStepId | undefined;
	let oldStepRoot: HTMLElement | null = null;
	const restoreLatch = createRestoreLatch();

	$effect.pre(() => {
		restoreLatch.note(restoring);
		const next = step;
		if (typeof document !== 'undefined' && previousStep !== undefined && previousStep !== next) {
			oldStepRoot = document.querySelector<HTMLElement>('.wizard-pane');
		}
		if (previousStep === undefined || previousStep === next || prefersReducedMotion()) {
			axisDir = 'none';
		} else {
			axisDir = wizardAxisDirection(previousStep, next);
		}
	});

	$effect(() => {
		const current = step;
		const prev = previousStep;
		previousStep = current;
		if (typeof document === 'undefined') return;
		const blocked = restoreLatch.consume(restoring);
		if (!shouldFocusWizardStepHeading({ previous: prev, next: current, restoring: blocked }))
			return;
		const heading = document.getElementById('wizard-step-heading');
		if (!(heading instanceof HTMLElement)) return;
		const fromPane = oldStepRoot;
		const move = () => {
			const currentPane = document.querySelector<HTMLElement>('.wizard-pane');
			if (!canMoveWizardStepFocus(document.activeElement, fromPane, document.body, currentPane))
				return;
			heading.focus();
		};
		if (prefersReducedMotion() || axisDir === 'none') {
			move();
			return;
		}
		const id = window.setTimeout(move, M3_MOTION_DURATION_MS.medium2);
		return () => window.clearTimeout(id);
	});
</script>

<div class="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
			{t.heading}
		</h1>
		<p class="text-ink-muted leading-relaxed">{t.lead}</p>
	</div>

	<Stepper current={step} label={t.stepsAria} {steps} />

	{#if warning}
		<div class="status-note" role="status">
			<span class="status-note__label">{t.note}</span>
			{warning}
		</div>
	{/if}

	{#key step}
		<section class="wizard-pane" data-axis={axisDir} aria-labelledby="wizard-step-heading">
			<h2 id="wizard-step-heading" class="sr-only" tabindex="-1">{stepLabel}</h2>
			{#if step === 'job'}
				<div class="space-y-5 border-t border-rule/70 pt-6" aria-busy={busy}>
					{#if busy}
						<BusyBar label={t.fetchingJob} />
					{/if}
					<Field
						id={WIZARD_FIELD.jobUrl}
						label={t.jobUrl}
						type="url"
						placeholder="https://…"
						bind:value={jobUrl}
						error={fieldError}
						oninput={clearFieldError}
					/>
					<Field
						id={WIZARD_FIELD.jobTitle}
						label={t.jobTitle}
						placeholder={t.jobTitlePlaceholder}
						hint={t.jobTitleHint}
						bind:value={manualTitle}
					/>
					<Field
						id={WIZARD_FIELD.jobPaste}
						label={t.jobPaste}
						placeholder={t.jobPastePlaceholder}
						multiline
						class="min-h-40"
						bind:value={jobPaste}
						oninput={clearFieldError}
					/>
					<label class="flex items-start gap-3 text-sm text-ink">
						<input
							type="checkbox"
							class="mt-1"
							bind:checked={assist}
							disabled={!canAssist || busy}
						/>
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
						<Button
							variant="filled"
							bind:buttonEl={actionButton}
							disabled={busy}
							onclick={goNextJob}
						>
							{busy ? t.fetching : copy.next}
						</Button>
						<Button variant="outlined" bind:buttonEl={leaveButton} onclick={requestLeave}
							>{copy.cancel}</Button
						>
						{#if busy && stepSlow}
							<Button variant="outlined" onclick={cancelStep}>{t.stopFetch}</Button>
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
			{:else if step === 'company'}
				<div class="space-y-5" aria-busy={busy}>
					{#if busy}
						<BusyBar label={t.researching} />
					{/if}
					{#if job}
						<div class="space-y-3 border-y border-rule/70 py-3 text-sm">
							<Field
								id={WIZARD_FIELD.jobTitle}
								label={t.jobTitle}
								bind:value={manualTitle}
								oninput={() => {
									if (job) job = { ...job, jobTitle: manualTitle.trim() || undefined };
								}}
							/>
							<p class="text-ink-muted">{job.companyName ?? t.companyTbd}</p>
						</div>
					{/if}
					<div class="space-y-5">
						<Field
							id="wizard-field-company-site"
							label={t.companySite}
							type="url"
							placeholder="https://company.com"
							bind:value={companyWebsite}
						/>
						<Field
							id="wizard-field-company-notes"
							label={t.notes}
							placeholder={t.notesPlaceholder}
							multiline
							class="min-h-28"
							bind:value={companyNotes}
						/>
						<label class="flex items-start gap-3 text-sm text-ink">
							<input
								type="checkbox"
								class="mt-1"
								bind:checked={assist}
								disabled={!canAssist || busy}
							/>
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
							<Button variant="text" onclick={goJob}>{copy.back}</Button>
							<Button variant="text" disabled={busy} onclick={skipCompany}>{t.skip}</Button>
							<Button
								variant="filled"
								bind:buttonEl={actionButton}
								disabled={busy}
								onclick={researchCompany}
							>
								{busy ? t.researchingBtn : copy.next}
							</Button>
							{#if busy && stepSlow}
								<Button variant="outlined" onclick={cancelStep}>{t.stopResearch}</Button>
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

					<div
						id={WIZARD_FIELD.outputs}
						class="flex flex-wrap gap-3"
						tabindex="-1"
						aria-describedby={fieldError ? WIZARD_FIELD.outputsError : undefined}
					>
						{#each [{ id: 'letter' as const, label: t.coverLetter }, { id: 'cv' as const, label: t.cv }] as opt (opt.id)}
							<button
								type="button"
								class={outputs.includes(opt.id) ? 'chip-btn-active px-4' : 'chip-btn px-4'}
								aria-pressed={outputs.includes(opt.id)}
								onclick={() => toggleOutput(opt.id)}
							>
								{opt.label}
							</button>
						{/each}
					</div>
					{#if fieldError}
						<p id={WIZARD_FIELD.outputsError} class="m3-field__error" role="alert">{fieldError}</p>
					{/if}

					{#if outputs.includes('letter')}
						<div class="border-t border-rule/70 pt-5">
							<LetterTemplatePicker
								templates={letterTemplates}
								selectedId={letterTemplateId}
								onSelect={selectLetterTemplate}
								lang={studioLang.current}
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
								lang={studioLang.current}
							/>
						</div>
					{/if}

					<div class="flex flex-wrap gap-3">
						<Button variant="text" onclick={goCompany}>{copy.back}</Button>
						<Button variant="filled" bind:buttonEl={actionButton} onclick={goCreate}>
							{t.create}
						</Button>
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
			{/if}
		</section>
	{/key}
</div>

<Dialog
	bind:open={leaveOpen}
	restoreEl={leaveButton}
	title={t.unfinished}
	description={copy.leaveProgress}
	confirmLabel={copy.continue}
	cancelLabel={copy.cancel}
	onConfirm={leave}
/>
