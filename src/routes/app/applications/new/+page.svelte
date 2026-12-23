<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext, onMount, tick } from 'svelte';
	import { safeParse } from 'valibot';
	import ApplicationWizard from '$lib/components/ApplicationWizard.svelte';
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
		normalizeWizardDraftFit,
		saveWizardDraft,
		WIZARD_DRAFT_VERSION,
		type WizardDraft
	} from '$lib/job/wizard-draft';
	import { toStepId } from '$lib/job/wizard-state';
	import { JobIngestOutcomeSchema, type JobIngestOutcome } from '$lib/job/ingest-outcome';
	import { loadProfile } from '$lib/profile/store';
	import { profileLooksReady } from '$lib/profile/merge';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		loadConnection,
		connectionMissingApiKey
	} from '$lib/ai/connection-store';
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
	import { wizardHasProgress } from '$lib/ux/confirm-interrupt';
	import { wizardCreateErrorMessage } from '$lib/ux/wizard-create-error';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import { loadStudioLang, STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import type { WizardStepId } from '$lib/ux/wizard-validate';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.wizard);

	let step = $state<WizardStepId>('job');
	let jobUrl = $state('');
	let jobPaste = $state('');
	let manualTitle = $state('');
	let companyWebsite = $state('');
	let companyNotes = $state('');
	let job = $state<JobTarget | null>(null);
	let jobImport = $state<JobIngestOutcome>();
	let facts = $state<CompanyFact[]>([]);
	let outputs = $state<ApplicationOutput[]>([]);
	let fit = $state(false);
	let templates = $state<CvTemplate[]>([]);
	let letterTemplates = $state<LetterTemplate[]>([]);
	let templateId = $state('harvard-college');
	let assist = $state(false);
	const connectionContext = getContext<AiConnectionContext>(AI_CONNECTION_CONTEXT);
	const canAssist = $derived(
		connectionContext.current?.status === 'ready' &&
			!connectionMissingApiKey(connectionContext.current)
	);
	$effect(() => {
		if (!canAssist) assist = false;
	});
	let letterTemplateId = $state(DEFAULT_LETTER_TEMPLATE_ID);
	/** Whole-application language — applies to briefing + CV + letter. */
	let lang = $state<ApplicationLang>('en');
	/** Once the user picks EN/PT, template changes only suggest, never overwrite. */
	let langTouched = $state(false);
	let busy = $state(false);
	let stepSlow = $state(false);
	let stepWait: ReturnType<typeof openWait> | null = null;
	const jobInputs = $derived({
		url: jobUrl.trim() || undefined,
		text: jobPaste.trim() || undefined,
		jobTitle: manualTitle.trim() || undefined,
		assist
	});
	const jobInputKey = $derived(JSON.stringify(jobInputs));
	let pendingJobInputs: string | null = null;
	let error = $state<string | null>(null);
	let warning = $state<string | null>(null);
	let actionButton = $state<HTMLButtonElement | null>(null);
	let hydrated = $state(false);
	let profile = $derived(loadProfile(studioLang.current));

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
			draftVersion: WIZARD_DRAFT_VERSION,
			step: toStepId(step),
			jobUrl,
			jobPaste,
			jobTitle: manualTitle,
			companyWebsite,
			companyNotes,
			job,
			jobImport,
			facts,
			outputs,
			fit,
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
		step = toStepId(draft.step);
		jobUrl = draft.jobUrl;
		jobPaste = draft.jobPaste;
		manualTitle = draft.jobTitle ?? draft.job?.jobTitle ?? '';
		companyWebsite = draft.companyWebsite;
		companyNotes = draft.companyNotes;
		job = draft.job;
		jobImport = draft.jobImport;
		facts = draft.facts;
		outputs = [...draft.outputs];
		fit = normalizeWizardDraftFit(draft.fit);
		templateId = draft.templateId ?? 'harvard-college';
		letterTemplateId = draft.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID;
		if (draft.lang === 'en' || draft.lang === 'pt') {
			lang = draft.lang;
			langTouched = true;
		}
	}

	onMount(() => {
		profile = loadProfile();
		if (!profileLooksReady(profile)) {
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

		void (async () => {
			await tick();
			hydrated = true;
		})();

		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			if (wizardHasProgress(snapshot())) {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => {
			cancelStep();
			window.removeEventListener('beforeunload', onBeforeUnload);
		};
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
		void jobImport;
		void facts;
		void outputs;
		void fit;
		void templateId;
		void letterTemplateId;
		void lang;
		persistDraft();
	});

	$effect(() => {
		const current = jobInputKey;
		if (pendingJobInputs !== null && pendingJobInputs !== current) cancelStep();
	});

	function toggleOutput(o: ApplicationOutput) {
		if (outputs.includes(o)) {
			outputs = outputs.filter((x) => x !== o);
		} else {
			outputs = [...outputs, o];
		}
		if (!langTouched) {
			lang = suggestLangFromModels(templateId, letterTemplateId, outputs);
		}
	}

	function toggleFit() {
		fit = !fit;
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
		jobImport = undefined;
		const signal = beginStep();
		const submitted = jobInputKey;
		pendingJobInputs = submitted;
		try {
			const res = await fetch('/api/job/ingest', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					...jobInputs,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (signal.aborted || submitted !== jobInputKey) return;
			if (!data.ok) {
				fail(
					data.code === 'timeout'
						? `${t.jobFetchTimeout} ${t.jobRetryOrPaste}`
						: data.code === 'response_too_large'
							? `${t.jobFetchTooLarge} ${t.jobPasteInstead}`
							: data.code === 'blocked_url'
								? `${t.jobFetchBlocked} ${t.jobPasteInstead}`
								: data.code === 'public_proxy_unavailable'
									? `${t.jobFetchProxy} ${t.jobPasteInstead}`
									: data.code === 'posting_mismatch'
										? `${t.jobFetchMismatch} ${t.jobPasteInstead}`
										: data.code === 'ambiguous_posting'
											? `${t.jobFetchAmbiguous} ${t.jobPasteInstead}`
											: (data.message ?? 'Job ingest failed.')
				);
				return;
			}
			job = data.job as JobTarget;
			if (job.jobTitle) manualTitle = job.jobTitle;
			facts = data.facts as CompanyFact[];
			const outcome = safeParse(JobIngestOutcomeSchema, data.outcome);
			jobImport = outcome.success ? outcome.output : undefined;
			step = 'outputs';
		} catch (err) {
			if (!signal.aborted && submitted === jobInputKey && !isAbortError(err)) {
				fail('Could not reach job ingest.');
			}
		} finally {
			pendingJobInputs = null;
			endStep();
			busy = false;
		}
	}

	async function researchCompany() {
		if (!companyWebsite.trim() && !companyNotes.trim()) {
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
		} catch (err) {
			if (!isAbortError(err)) fail('Could not reach company research.');
		} finally {
			endStep();
			busy = false;
		}
	}

	function create() {
		if (!job) return;
		const active = loadProfile(studioLang.current);
		if (!profileLooksReady(active)) {
			void goto(resolve('/app/profile?return=/app/applications/new'));
			return;
		}
		profile = active;
		if (manualTitle.trim()) job = { ...job, jobTitle: manualTitle.trim() };
		let app;
		try {
			app = createApplication({
				job,
				outputs,
				fit: outputs.length > 0 || normalizeWizardDraftFit(fit),
				profileId: profile?.id,
				templateId: outputs.includes('cv') ? templateId : undefined,
				letterTemplateId: outputs.includes('letter') ? letterTemplateId : undefined,
				companyWebsite: companyWebsite.trim() || undefined,
				companyNotes: companyNotes.trim() || undefined,
				companyFacts: facts,
				lang
			});
		} catch (err) {
			fail(wizardCreateErrorMessage(err, studioLang.current));
			return;
		}
		saveApplication(app);
		clearWizardDraft();
		goto(resolve(`/app/applications/${app.id}`));
	}

	function leave() {
		clearWizardDraft();
		goto(resolve('/app'));
	}
</script>

<svelte:head>
	<title>{t.title}</title>
</svelte:head>

<ApplicationWizard
	restoring={!hydrated}
	bind:step
	bind:jobUrl
	bind:jobPaste
	bind:manualTitle
	bind:companyWebsite
	bind:companyNotes
	bind:job
	{facts}
	bind:outputs
	bind:fit
	{templates}
	{letterTemplates}
	{templateId}
	{letterTemplateId}
	bind:lang
	bind:assist
	{canAssist}
	{busy}
	{stepSlow}
	{error}
	{warning}
	{jobImport}
	bind:actionButton
	{ingestJob}
	{researchCompany}
	{create}
	{cancelStep}
	{leave}
	{toggleOutput}
	{toggleFit}
	{selectTemplate}
	{selectLetterTemplate}
	{setLang}
	{profile}
/>
