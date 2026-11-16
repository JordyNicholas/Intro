<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext, onMount, tick } from 'svelte';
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
	import { wizardHasProgress } from '$lib/ux/confirm-interrupt';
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
	let facts = $state<CompanyFact[]>([]);
	let outputs = $state<ApplicationOutput[]>([]);
	/** Fit map is not on this UI yet (U-F3-6); keep it so a v2 dump is not wiped. */
	let fit = $state(false);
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
			draftVersion: 2,
			step,
			jobUrl,
			jobPaste,
			jobTitle: manualTitle,
			companyWebsite,
			companyNotes,
			job,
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

	function toWizardUiStep(id: WizardDraft['step']): WizardStepId {
		if (id === 'outputs') return 'outputs';
		if (id === 'details' || id === 'company') return 'company';
		return 'job';
	}

	function applyDraft(draft: WizardDraft) {
		step = toWizardUiStep(draft.step);
		jobUrl = draft.jobUrl;
		jobPaste = draft.jobPaste;
		manualTitle = draft.jobTitle ?? draft.job?.jobTitle ?? '';
		companyWebsite = draft.companyWebsite;
		companyNotes = draft.companyNotes;
		job = draft.job;
		facts = draft.facts;
		outputs = [...draft.outputs];
		fit = Boolean(draft.fit);
		templateId = draft.templateId ?? 'harvard-college';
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
		void fit;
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
	bind:actionButton
	{ingestJob}
	{researchCompany}
	{skipCompany}
	{create}
	{cancelStep}
	{leave}
	{toggleOutput}
	{selectTemplate}
	{selectLetterTemplate}
	{setLang}
/>
