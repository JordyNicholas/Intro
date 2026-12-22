<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import type { JobIngestOutcome } from '$lib/job/ingest-outcome';
	import { getContext, onDestroy, untrack } from 'svelte';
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
	import { createTotalAnnouncer } from '$lib/ux/wizard-step-announce';
	import {
		canMoveWizardStepFocus,
		createRestoreLatch,
		shouldFocusWizardStepHeading
	} from '$lib/ux/wizard-step-focus';
	import { resolve } from '$app/paths';
	import {
		WIZARD_FIELD,
		firstJobPendingId,
		focusWizardPending,
		idForGateField,
		stepForGateField,
		type WizardStepId
	} from '$lib/ux/wizard-validate';
	import {
		FIT_CARD_SELECTABLE,
		WIZARD_DRAFT_VERSION,
		type WizardDraft
	} from '$lib/job/wizard-draft';
	import {
		gates,
		selectedOutputs,
		stepPosition,
		toStepId,
		visibleSteps,
		type Gate
	} from '$lib/job/wizard-state';
	import type { Profile } from '$lib/domain/profile';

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
		fit = $bindable(false),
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
		jobImport,
		actionButton = $bindable(null),
		ingestJob,
		researchCompany,
		create,
		cancelStep,
		leave,
		toggleOutput,
		toggleFit,
		selectTemplate,
		selectLetterTemplate,
		setLang,
		restoring = false,
		profile = null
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
		fit?: boolean;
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
		jobImport?: JobIngestOutcome;
		actionButton?: HTMLButtonElement | null;
		ingestJob: () => void;
		researchCompany: () => void;
		create: () => void;
		cancelStep: () => void;
		leave: () => void;
		toggleOutput: (o: ApplicationOutput) => void;
		toggleFit: () => void;
		selectTemplate: (id: string) => void;
		selectLetterTemplate: (id: string) => void;
		setLang: (next: ApplicationLang) => void;
		/** True while the parent is applying a persisted draft — do not focus the step heading. */
		restoring?: boolean;
		profile?: Profile | null;
	} = $props();

	const fitSelectable = FIT_CARD_SELECTABLE;

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.wizard);
	const logicDraft = $derived({
		draftVersion: WIZARD_DRAFT_VERSION,
		step: toStepId(step),
		jobUrl,
		jobPaste,
		jobTitle: manualTitle,
		companyWebsite,
		companyNotes,
		job,
		facts,
		outputs,
		fit: fitSelectable && fit,
		templateId,
		letterTemplateId,
		lang,
		updatedAt: ''
	} satisfies WizardDraft);
	const vis = $derived(visibleSteps(logicDraft));
	const pos = $derived(stepPosition(vis, toStepId(step)));
	const currentId = $derived(pos.id);
	const selected = $derived(selectedOutputs(logicDraft));
	const steps = $derived(
		vis.ids.map((id) => ({
			id,
			label: id === 'job' ? t.job : id === 'outputs' ? t.outputs : t.details
		}))
	);
	const caption = $derived(
		pos.total != null ? t.stepNofM(pos.index, pos.total) : t.stepN(pos.index)
	);
	const comboText = $derived(
		selected.none
			? t.comboNone
			: selected.cv && selected.letter
				? t.comboBoth
				: selected.letter
					? t.comboLetter
					: selected.cv
						? t.comboCv
						: t.comboMap
	);
	const gateList = $derived(gates(logicDraft, profile));
	const noneSelected = $derived(gateList.some((g) => g.code === 'no_output_selected'));
	const blockingGate = $derived(gateList.find((g) => g.blocking) ?? null);
	const wantsLetter = $derived(selected.letter);
	const titleGate = $derived(
		gateList.find((g) => g.code === 'missing_job_title' && g.blocking) ?? null
	);
	const inlineGates = $derived(
		gateList.filter((g) => g.blocking && g.fieldRef && g.code !== 'missing_job_title')
	);
	const basicDrafts = $derived(gateList.filter((g) => g.code === 'jd_empty' && !g.blocking));
	const profileHref = resolve('/app/profile?return=/app/applications/new');

	let fieldError = $state<{ message: string; fieldId: string } | null>(null);
	let leaveOpen = $state(false);
	let leaveButton = $state<HTMLButtonElement | null>(null);
	let liveText = $state('');
	let pendingFocusId = $state<string | null>(null);
	const jobUrlError = $derived(
		fieldError?.fieldId === WIZARD_FIELD.jobUrl ? fieldError.message : null
	);
	const outputsError = $derived(
		fieldError?.fieldId === WIZARD_FIELD.outputs ? fieldError.message : null
	);
	const announcer = createTotalAnnouncer((text) => {
		liveText = text;
	});
	onDestroy(() => announcer.dispose());

	function gateCopy(gate: Gate): string {
		if (gate.code === 'jd_empty' && gate.blocking) return t.gateJdFit;
		if (gate.code === 'jd_empty') return t.basicDraft;
		if (gate.code === 'review_pending') return t.gateReview;
		if (gate.code === 'profile_empty') return t.gateProfile;
		if (gate.code === 'missing_job_title') return t.gateJobTitle;
		return t.outputsNeedOne;
	}

	function clearFieldError() {
		fieldError = null;
	}

	function setFieldError(message: string, fieldId: string) {
		fieldError = { message, fieldId };
	}

	function showBlocking(gate: Gate) {
		if (gate.code === 'no_output_selected') {
			setFieldError(gateCopy(gate), WIZARD_FIELD.outputs);
		} else if (gate.code === 'missing_job_title') {
			setFieldError(gateCopy(gate), idForGateField(gate.fieldRef));
		}
		const id = idForGateField(gate.fieldRef);
		const target = stepForGateField(gate.fieldRef);
		if (target && currentId !== target) {
			pendingFocusId = id;
			step = target;
			return;
		}
		focusWizardPending(id);
	}

	function goNextJob() {
		const pending = firstJobPendingId(jobUrl, jobPaste);
		if (pending) {
			setFieldError(t.jobNeedSource, pending);
			focusWizardPending(pending);
			return;
		}
		clearFieldError();
		ingestJob();
	}

	function goNextOutputs() {
		if (blockingGate) {
			showBlocking(blockingGate);
			return;
		}
		clearFieldError();
		if (vis.ids.includes('details')) {
			step = 'details';
			return;
		}
		create();
	}

	function goCreate() {
		if (blockingGate) {
			showBlocking(blockingGate);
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
		clearFieldError();
		step = 'job';
	}

	function goOutputs() {
		clearFieldError();
		step = 'outputs';
	}

	$effect(() => {
		const id = toStepId(step);
		if (!vis.ids.includes(id)) {
			step = vis.ids[vis.ids.length - 1] ?? 'job';
		}
	});

	$effect(() => {
		const total = vis.total;
		announcer.note(total, total != null ? t.stepsChanged(total) : t.stepsUnknown, restoring);
	});

	const stepLabel = $derived(steps.find((s) => s.id === currentId)?.label ?? '');
	let axisDir = $state<AxisDirection>('none');
	let previousStep: WizardStepId | undefined;
	let oldStepRoot: HTMLElement | null = null;
	const restoreLatch = createRestoreLatch();

	$effect.pre(() => {
		restoreLatch.note(restoring);
		const next = currentId;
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
		const current = currentId;
		const prev = previousStep;
		previousStep = current;
		if (typeof document === 'undefined') return;
		const blocked = restoreLatch.consume(restoring);
		// Gate-field focus owns this navigation. untrack so resetting
		// pendingFocusId to null does not re-run and steal heading focus.
		if (untrack(() => pendingFocusId)) return;
		if (!shouldFocusWizardStepHeading({ previous: prev, next: current, restoring: blocked }))
			return;
		const heading = document.getElementById('wizard-step-heading');
		if (!(heading instanceof HTMLElement)) return;
		const fromPane = oldStepRoot;
		const move = () => {
			if (!canMoveWizardStepFocus(document.activeElement, fromPane, document.body)) return;
			heading.focus();
		};
		if (prefersReducedMotion() || axisDir === 'none') {
			move();
			return;
		}
		const id = window.setTimeout(move, M3_MOTION_DURATION_MS.medium2);
		return () => window.clearTimeout(id);
	});

	$effect(() => {
		if (!pendingFocusId) return;
		const id = pendingFocusId;
		pendingFocusId = null;
		focusWizardPending(id);
	});
</script>

{#snippet blockingGateNote(g: Gate)}
	<p class="m3-field__error" role="alert" data-gate={g.code}>
		{gateCopy(g)}
		{#if g.fieldRef === 'profile'}
			<a id={idForGateField(g.fieldRef)} class="m3-gate-link" href={profileHref}>{t.goToProfile}</a>
		{:else if g.fieldRef}
			<button type="button" class="m3-gate-link" onclick={() => showBlocking(g)}
				>{t.goToField}</button
			>
		{/if}
	</p>
{/snippet}

<div class="studio-entry flex max-w-[64rem] flex-1 flex-col gap-6">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
			{t.heading}
		</h1>
		<p class="text-ink-muted leading-relaxed">{t.lead}</p>
	</div>

	<Stepper
		current={currentId}
		label={t.stepsAria}
		{steps}
		position={pos}
		{caption}
		{liveText}
		pendingHint={pos.totalKnown ? '' : t.stepsPending}
	/>

	{#if jobImport && currentId !== 'job'}
		<div
			class="status-note"
			role="status"
			data-job-import={jobImport.source}
			data-fetch-failure={jobImport.fetchFailure}
		>
			{#if jobImport.fetchFailure === 'timeout'}
				<p>{t.jobFetchTimeout}</p>
			{:else if jobImport.fetchFailure === 'response_too_large'}
				<p>{t.jobFetchTooLarge}</p>
			{:else if jobImport.fetchFailure === 'blocked_url'}
				<p>{t.jobFetchBlocked}</p>
			{:else if jobImport.fetchFailure === 'public_proxy_unavailable'}
				<p>{t.jobFetchProxy}</p>
			{:else if jobImport.fetchFailure === 'posting_mismatch'}
				<p>{t.jobFetchMismatch}</p>
			{:else if jobImport.fetchFailure === 'ambiguous_posting'}
				<p>{t.jobFetchAmbiguous}</p>
			{/if}
			<p>
				{t.jobImport[
					(jobImport.fetchFailure === 'timeout' ||
						jobImport.fetchFailure === 'response_too_large' ||
						jobImport.fetchFailure === 'posting_mismatch' ||
						jobImport.fetchFailure === 'blocked_url' ||
						jobImport.fetchFailure === 'public_proxy_unavailable' ||
						jobImport.fetchFailure === 'ambiguous_posting') &&
					jobImport.source === 'paste_fallback'
						? 'paste'
						: jobImport.source
				]}
			</p>
			{#if jobImport.locationConflict}
				<p>{t.jobLocationConflict}</p>
			{/if}
			{#if jobImport.assistance !== 'off'}
				<p>{t.jobAssistance[jobImport.assistance]}</p>
			{/if}
		</div>
	{/if}

	{#if warning}
		<div class="status-note" role="status">
			<span class="status-note__label">{t.note}</span>
			{warning}
		</div>
	{/if}

	{#key currentId}
		<section
			class="wizard-pane studio-entry-panel p-4 sm:p-7"
			data-axis={axisDir}
			aria-labelledby="wizard-step-heading"
		>
			<h2 id="wizard-step-heading" class="sr-only" tabindex="-1">{stepLabel}</h2>
			{#if currentId === 'job'}
				<div class="space-y-5" aria-busy={busy}>
					{#if busy}
						<BusyBar label={t.fetchingJob} />
					{/if}
					<Field
						id={WIZARD_FIELD.jobUrl}
						label={t.jobUrl}
						type="url"
						placeholder="https://…"
						bind:value={jobUrl}
						error={jobUrlError}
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
						<Button
							variant="outlined"
							class="action-cancel"
							bind:buttonEl={leaveButton}
							onclick={requestLeave}><ActionIcon kind="cancel" />{copy.cancel}</Button
						>
						{#if busy && stepSlow}
							<Button variant="outlined" class="action-cancel" onclick={cancelStep}
								><ActionIcon kind="cancel" />{t.stopFetch}</Button
							>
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
			{:else if currentId === 'outputs'}
				<div class="space-y-6">
					<fieldset
						id={WIZARD_FIELD.outputs}
						class="m3-choice-group"
						tabindex="-1"
						aria-describedby={outputsError ? WIZARD_FIELD.outputsError : undefined}
					>
						<legend class="m3-choice-group__legend">{t.outputsGroup}</legend>
						<label class="m3-choice-card" data-checked={outputs.includes('letter')}>
							<input
								id="wizard-output-letter"
								type="checkbox"
								checked={outputs.includes('letter')}
								aria-labelledby="wizard-output-letter-title"
								aria-describedby="wizard-output-letter-lead"
								onchange={() => toggleOutput('letter')}
							/>
							<span>
								<span id="wizard-output-letter-title" class="m3-choice-card__title"
									>{t.coverLetter}</span
								>
								<span id="wizard-output-letter-lead" class="m3-choice-card__lead"
									>{t.coverLetterLead}</span
								>
							</span>
						</label>
						<label class="m3-choice-card" data-checked={outputs.includes('cv')}>
							<input
								id="wizard-output-cv"
								type="checkbox"
								checked={outputs.includes('cv')}
								aria-labelledby="wizard-output-cv-title"
								aria-describedby="wizard-output-cv-lead"
								onchange={() => toggleOutput('cv')}
							/>
							<span>
								<span id="wizard-output-cv-title" class="m3-choice-card__title">{t.cv}</span>
								<span id="wizard-output-cv-lead" class="m3-choice-card__lead">{t.cvLead}</span>
							</span>
						</label>
						<label
							class="m3-choice-card"
							data-checked={outputs.length > 0 || (fitSelectable && fit)}
							data-disabled={!fitSelectable || outputs.length > 0 ? 'true' : undefined}
						>
							<input
								id="wizard-output-fit"
								type="checkbox"
								disabled={!fitSelectable || outputs.length > 0}
								checked={outputs.length > 0 || (fitSelectable && fit)}
								aria-labelledby="wizard-output-fit-title"
								aria-describedby="wizard-output-fit-lead"
								onchange={() => {
									if (fitSelectable && outputs.length === 0) toggleFit();
								}}
							/>
							<span>
								<span id="wizard-output-fit-title" class="m3-choice-card__title">{t.fitMap}</span>
								<span id="wizard-output-fit-lead" class="m3-choice-card__lead"
									>{outputs.length ? t.fitMapRequired : t.fitMapLead}</span
								>
							</span>
						</label>
					</fieldset>
					<p class="text-sm text-ink-muted" data-output-combo>{comboText}</p>
					{#if outputsError}
						<p id={WIZARD_FIELD.outputsError} class="m3-field__error" role="alert">
							{outputsError}
						</p>
					{/if}
					{#each inlineGates as g (g.code + g.output)}
						{@render blockingGateNote(g)}
					{/each}
					<div class="flex flex-wrap gap-3">
						<Button variant="text" onclick={goJob}>{copy.back}</Button>
						<button
							type="button"
							class="m3-btn m3-btn--filled m3-state-layer btn-primary overflow-hidden rounded-full"
							aria-disabled={noneSelected ? 'true' : undefined}
							bind:this={actionButton}
							onclick={goNextOutputs}
						>
							{copy.continue}
						</button>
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
			{:else}
				<div class="space-y-6" aria-busy={busy}>
					{#if busy}
						<BusyBar label={t.researching} />
					{/if}

					{#if wantsLetter}
						<Field
							id={WIZARD_FIELD.jobTitle}
							label={t.jobTitle}
							placeholder={t.jobTitlePlaceholder}
							hint={t.jobTitleRequired}
							bind:value={manualTitle}
							error={titleGate ? t.gateJobTitle : null}
							oninput={clearFieldError}
						/>
					{/if}

					{#each inlineGates as g (g.code + g.output)}
						{@render blockingGateNote(g)}
					{/each}
					{#each basicDrafts as g (g.code + g.output)}
						<p class="status-note" role="status">{gateCopy(g)}</p>
					{/each}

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

					<div class="space-y-5 border-t border-rule/70 pt-5">
						<p class="text-sm text-ink-muted">{t.proposed(facts.length)}</p>
						{#if job}
							<p class="text-ink-muted">{job.companyName ?? t.companyTbd}</p>
						{/if}
						<Field
							id="wizard-field-company-site"
							label={t.companySite}
							type="url"
							placeholder="https://company.com"
							bind:value={companyWebsite}
						/>
						<Field
							id={WIZARD_FIELD.companyNotes}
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
							<Button variant="outlined" disabled={busy} onclick={researchCompany}>
								{busy ? t.researchingBtn : t.gather}
							</Button>
							{#if busy && stepSlow}
								<Button variant="outlined" class="action-cancel" onclick={cancelStep}
									><ActionIcon kind="cancel" />{t.stopResearch}</Button
								>
							{/if}
						</div>
					</div>

					<div class="flex flex-wrap gap-3">
						<Button variant="text" onclick={goOutputs}>{copy.back}</Button>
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
	confirmIntent="discard"
	confirmLabel={copy.continue}
	cancelLabel={copy.cancel}
	onConfirm={leave}
/>
