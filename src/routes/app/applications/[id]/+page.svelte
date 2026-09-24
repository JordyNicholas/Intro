<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Application, ApplicationLang, CompanyFact } from '$lib/domain/application';
	import { approvedFacts, resolveApplicationLang } from '$lib/domain/application';
	import { deleteApplication, getApplication, saveApplication } from '$lib/job/store';
	import { loadConnection } from '$lib/ai/connection-store';
	import { loadProfile } from '$lib/profile/store';
	import { getTemplate, listTemplates } from '$lib/cv/templates';
	import type { CvTemplate } from '$lib/domain/template';
	import TemplatePicker from '$lib/components/cv/TemplatePicker.svelte';
	import LetterTemplatePicker from '$lib/components/letter/LetterTemplatePicker.svelte';
	import {
		DEFAULT_LETTER_TEMPLATE_ID,
		getLetterTemplate,
		listLetterTemplates,
		savePreferredLetterTemplateId
	} from '$lib/letter/templates';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { debounce } from '$lib/ux/debounce';
	import { tailorFallbackNotice, type TailorFallbackReason } from '$lib/ai/fallback-reason';
	import {
		claimClampsUntilWide,
		formatMetadataFact,
		groupNarrativeBySource,
		partitionCompanyFacts
	} from '$lib/text/claims';
	import { deskCopy, deskFailure } from '$lib/ux/desk-copy';
	import { applicationWithJobHints } from '$lib/job/job-url';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import { cvOnePageWarn } from '$lib/cv/page-warn';
	import type { Component } from 'svelte';
	import { onDestroy, tick } from 'svelte';
	import type { ReviseSelectionRequest } from '$lib/components/LetterEditor.svelte';

	type EditorProps = {
		html: string;
		onChange?: (html: string) => void;
		onReviseSelection?: (req: ReviseSelectionRequest) => Promise<string | null>;
		reviseEnabled?: boolean;
	};

	type ActionError = 'cv' | 'letter' | 'revise-cv' | 'revise-letter';

	let app = $state<Application | null>(null);
	let ready = $state(false);
	let notice = $state<string | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let busyCv = $state(false);
	let letterSlow = $state(false);
	let cvSlow = $state(false);
	let letterWait: ReturnType<typeof openWait> | null = null;
	let cvWait: ReturnType<typeof openWait> | null = null;
	/** Whole-application language — briefing, CV, letter, revise. */
	let lang = $state<ApplicationLang>('en');
	let templates = $state<CvTemplate[]>([]);
	let letterTemplates = $state<LetterTemplate[]>([]);
	/** Lazy TipTap editor — prose and rewrite only. PDF and print paint the draft. */
	let LetterEditor = $state<Component<EditorProps> | null>(null);
	let editorLoading = $state(false);
	let reviseEnabled = $state(false);
	let errorScope = $state<ActionError | null>(null);
	let errorReturn = $state<HTMLButtonElement | null>(null);
	let cvGenerateButton = $state<HTMLButtonElement | null>(null);
	let letterGenerateButton = $state<HTMLButtonElement | null>(null);
	let pane = $state<'draft' | 'facts'>('facts');
	/** Generate and the editors stay closed until the person leaves the review task. */
	let advanced = $state(false);
	let openedAppId = '';
	let jobTitleDraft = $state('');
	let jobTitleAppId = '';
	const copy = $derived(deskCopy(lang));

	const persistDraft = debounce((next: Application) => {
		saveApplication(next);
	}, 400);

	const showCv = $derived(Boolean(app?.outputs.includes('cv')));
	const showLetter = $derived(Boolean(app?.outputs.includes('letter')));
	const dualOutputs = $derived(showCv && showLetter);
	const hasAnyDraft = $derived(Boolean(app?.cvHtml || app?.letterHtml));
	const factPartitions = $derived(
		app ? partitionCompanyFacts(app.companyFacts) : { metadata: [], narrative: [] }
	);
	const narrativeProposed = $derived(
		factPartitions.narrative.filter((f) => f.status === 'proposed').length
	);
	const narrativeGroups = $derived(groupNarrativeBySource(factPartitions.narrative));
	const reviewDone = $derived(narrativeProposed === 0);
	const cvPageWarn = $derived(
		app?.cvHtml
			? cvOnePageWarn(app.cvHtml, getTemplate(app.templateId).density ?? 'balanced', app.templateId)
			: null
	);

	function suggestLangFromApp(nextApp: Application): ApplicationLang {
		const resolved = resolveApplicationLang(nextApp, 'en');
		if (nextApp.lang || nextApp.cvLang || nextApp.letterLang) return resolved;
		const cvDefault = getTemplate(nextApp.templateId).defaultLang ?? 'en';
		const letterDefault =
			getLetterTemplate(nextApp.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID).defaultLang ?? 'en';
		const wantCv = nextApp.outputs.includes('cv');
		const wantLetter = nextApp.outputs.includes('letter');
		if ((wantCv && cvDefault === 'pt') || (wantLetter && letterDefault === 'pt')) return 'pt';
		return 'en';
	}

	$effect(() => {
		if (!browser) return;
		if (!loadConnection()) {
			goto(resolve('/setup/ai'));
			return;
		}
		const id = page.params.id;
		const loaded = id ? getApplication(id) : null;
		const hinted = loaded ? applicationWithJobHints(loaded) : null;
		if (hinted && loaded && hinted !== loaded) saveApplication(hinted);
		const nextApp = hinted;
		const nextTemplates = listTemplates();
		const nextLetterTemplates = listLetterTemplates();
		app = nextApp;
		templates = nextTemplates;
		letterTemplates = nextLetterTemplates;
		if (nextApp) {
			lang = suggestLangFromApp(nextApp);
			// Persist canonical lang for older apps that only had cvLang/letterLang.
			if (!nextApp.lang) {
				const migrated = {
					...nextApp,
					lang,
					cvLang: lang,
					letterLang: lang
				};
				app = migrated;
				saveApplication(migrated);
			}
		}
		const connection = loadConnection();
		reviseEnabled = Boolean(connection && connection.status === 'ready');
		ready = true;
		if (!nextApp) notice = 'Application not found.';
	});

	function ensureEditor() {
		if (!browser || LetterEditor || editorLoading) return;
		editorLoading = true;
		void import('$lib/components/LetterEditor.svelte')
			.then((mod) => {
				LetterEditor = mod.default;
			})
			.finally(() => {
				editorLoading = false;
			});
	}

	$effect(() => {
		if (!browser || !app) return;
		if (app.cvHtml || app.letterHtml) ensureEditor();
	});

	function reportError(scope: ActionError, message: string, button: HTMLButtonElement | null) {
		errorReturn = button;
		errorScope = scope;
		error = message;
	}

	function clearError() {
		if (!error) return;
		const back = errorReturn;
		error = null;
		errorScope = null;
		errorReturn = null;
		queueMicrotask(() => back?.focus());
	}

	$effect(() => {
		const message = error;
		const scope = errorScope;
		if (!message || !scope) return;
		queueMicrotask(() => document.getElementById(`action-error-${scope}`)?.focus());
	});

	$effect(() => {
		if (!app) return;
		if (app.id === jobTitleAppId) return;
		jobTitleAppId = app.id;
		jobTitleDraft = app.job.jobTitle ?? '';
	});

	$effect(() => {
		if (!app) return;
		if (app.id === openedAppId) return;
		openedAppId = app.id;
		const hasDraft = Boolean(app.cvHtml || app.letterHtml);
		const pastReview = app.status !== 'draft' && narrativeProposed === 0;
		advanced = hasDraft || pastReview;
		pane = advanced ? 'draft' : 'facts';
	});

	async function focusHeading(id: string) {
		await tick();
		document.getElementById(id)?.focus();
	}

	function continueToGenerate() {
		if (!reviewDone) return;
		advanced = true;
		pane = 'draft';
		void focusHeading('generate-heading');
	}

	function toggleDeskPane() {
		const next = pane === 'draft' ? 'facts' : 'draft';
		pane = next;
		void focusHeading(next === 'draft' ? 'generate-heading' : 'facts-heading');
	}

	function commitJobTitle(value: string) {
		if (!app) return;
		const jobTitle = value.trim() || undefined;
		if (jobTitle === app.job.jobTitle) return;
		const job = { ...app.job, jobTitle };
		const previous = [app.job.companyName, app.job.jobTitle].filter(Boolean).join(' · ');
		const rebuilt = [job.companyName, job.jobTitle].filter(Boolean).join(' · ');
		const label =
			app.label === previous || app.label === 'Untitled application'
				? rebuilt || app.label
				: app.label;
		persist({ ...app, job, label });
	}

	onDestroy(() => {
		persistDraft.flush();
	});

	function persist(next: Application) {
		persistDraft.cancel();
		app = next;
		saveApplication(next);
	}

	function setFactStatus(id: string, status: CompanyFact['status']) {
		if (!app) return;
		persist({
			...app,
			companyFacts: app.companyFacts.map((f) => (f.id === id ? { ...f, status } : f)),
			// Facts changed — rebuild briefing on next generate
			companyBriefing: undefined
		});
	}

	function setTemplate(id: string) {
		if (!app) return;
		if (id === app.templateId) return;
		if (
			app.cvHtml &&
			!confirmInterrupt('Changing the CV model keeps the current draft until you regenerate.')
		) {
			return;
		}
		persist({ ...app, templateId: id });
		notice = app.cvHtml
			? 'CV model updated. Regenerate the CV column to apply the new structure.'
			: null;
	}

	function setLetterTemplate(id: string) {
		if (!app) return;
		if (id === (app.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID)) return;
		if (
			app.letterHtml &&
			!confirmInterrupt('Changing the letter model keeps the current draft until you regenerate.')
		) {
			return;
		}
		persist({ ...app, letterTemplateId: id });
		savePreferredLetterTemplateId(id);
		notice = app.letterHtml
			? 'Letter model updated. Regenerate the letter column to apply the new structure.'
			: null;
	}

	function setAppLang(next: ApplicationLang) {
		if (!app || next === lang) return;
		const hasDrafts = Boolean(app.cvHtml || app.letterHtml || app.companyBriefing);
		if (
			hasDrafts &&
			!confirmInterrupt(
				'Changing language clears the company briefing. Regenerate CV and letter drafts in the new language.'
			)
		) {
			return;
		}
		lang = next;
		persist({
			...app,
			lang: next,
			cvLang: next,
			letterLang: next,
			companyBriefing: undefined
		});
		notice =
			'Language set to ' +
			next.toUpperCase() +
			'. Briefing will rebuild on next generate; regenerate drafts to rewrite in this language.';
	}

	async function generateLetter() {
		if (!app) return;
		const profile = loadProfile();
		if (!profile) {
			reportError('letter', copy.importProfile, letterGenerateButton);
			return;
		}
		if (!app.outputs.includes('letter')) {
			reportError('letter', copy.noLetter, letterGenerateButton);
			return;
		}
		if (
			app.letterHtml &&
			!confirmInterrupt('Regenerate replaces the current cover letter draft.')
		) {
			return;
		}
		if (!reviewDone) {
			reportError('letter', copy.finishReview, letterGenerateButton);
			return;
		}
		busy = true;
		clearError();
		notice = null;
		letterWait?.finish();
		letterWait = openWait((slow) => {
			letterSlow = slow;
		});
		try {
			const connection = loadConnection();
			const res = await fetch('/api/generate/letter', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ application: app, profile, connection, lang }),
				signal: letterWait.signal
			});
			const data = await res.json();
			if (!data.ok) {
				reportError('letter', deskFailure(copy.letterFailed, data.message), letterGenerateButton);
				return;
			}
			persist({
				...app,
				letterHtml: data.html,
				lang: data.lang,
				letterLang: data.lang,
				cvLang: data.lang,
				letterVia: data.via,
				letterTemplateId: data.letterTemplateId ?? app.letterTemplateId,
				companyBriefing: data.companyBriefing ?? app.companyBriefing,
				status: 'generated'
			});
			lang = data.lang;
			notice = tailorFallbackNotice(
				'Letter',
				getLetterTemplate(data.letterTemplateId ?? app.letterTemplateId).name,
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined
			);
		} catch (err) {
			if (!isAbortError(err)) {
				reportError('letter', copy.letterUnreachable, letterGenerateButton);
			}
		} finally {
			letterWait?.finish();
			letterWait = null;
			busy = false;
		}
	}

	function cancelLetter() {
		letterWait?.cancel();
	}

	async function generateCv() {
		if (!app) return;
		const profile = loadProfile();
		if (!profile) {
			reportError('cv', copy.importProfile, cvGenerateButton);
			return;
		}
		if (!app.outputs.includes('cv')) {
			reportError('cv', copy.noCv, cvGenerateButton);
			return;
		}
		if (app.cvHtml && !confirmInterrupt('Regenerate replaces the current CV draft.')) {
			return;
		}
		if (!reviewDone) {
			reportError('cv', copy.finishReview, cvGenerateButton);
			return;
		}
		busyCv = true;
		clearError();
		notice = null;
		cvWait?.finish();
		cvWait = openWait((slow) => {
			cvSlow = slow;
		});
		try {
			const connection = loadConnection();
			const res = await fetch('/api/generate/cv', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: app,
					profile,
					connection,
					templateId: app.templateId,
					template: getTemplate(app.templateId),
					lang
				}),
				signal: cvWait.signal
			});
			const data = await res.json();
			if (!data.ok) {
				reportError('cv', deskFailure(copy.cvFailed, data.message), cvGenerateButton);
				return;
			}
			persist({
				...app,
				cvHtml: data.html,
				lang: data.lang,
				cvLang: data.lang,
				letterLang: data.lang,
				templateId: data.templateId,
				companyBriefing: data.companyBriefing ?? app.companyBriefing,
				status: 'generated'
			});
			lang = data.lang;
			notice = tailorFallbackNotice(
				'CV',
				getTemplate(data.templateId).name,
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined
			);
		} catch (err) {
			if (!isAbortError(err)) {
				reportError('cv', copy.cvUnreachable, cvGenerateButton);
			}
		} finally {
			cvWait?.finish();
			cvWait = null;
			busyCv = false;
		}
	}

	function cancelCv() {
		cvWait?.cancel();
	}

	function onLetterChange(html: string) {
		if (!app) return;
		const next = { ...app, letterHtml: html };
		app = next;
		persistDraft(next);
	}

	function onCvChange(html: string) {
		if (!app) return;
		const next = { ...app, cvHtml: html };
		app = next;
		persistDraft(next);
	}

	function reviseNotice(
		via: string,
		fallbackReason: TailorFallbackReason | undefined,
		latencyMs?: number
	) {
		const latency = typeof latencyMs === 'number' ? ` · ${latencyMs}ms` : '';
		if (via === 'llm') {
			notice = `Selection rewritten with grounded AI assist${latency}.`;
			return;
		}
		switch (fallbackReason) {
			case 'no_provider':
				notice = `Rewrite needs a ready AI connection (Manual keeps the original).${latency}`;
				break;
			case 'ungrounded':
				notice = `Rewrite failed grounding checks — kept your original text.${latency}`;
				break;
			case 'incomplete':
				notice = `Rewrite returned too little text — kept your original.${latency}`;
				break;
			case 'error':
				notice = `Rewrite request failed — kept your original text.${latency}`;
				break;
			default:
				notice = `Selection unchanged.${latency}`;
		}
	}

	async function reviseSelection(
		kind: 'letter' | 'cv',
		req: ReviseSelectionRequest
	): Promise<string | null> {
		if (!app) return null;
		const profile = loadProfile();
		if (!profile) {
			reportError(kind === 'cv' ? 'revise-cv' : 'revise-letter', copy.importProfile, null);
			return null;
		}
		clearError();
		try {
			const connection = loadConnection();
			const res = await fetch('/api/revise', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: app,
					profile,
					connection,
					lang,
					documentKind: kind,
					selectedText: req.selectedText,
					surroundingText: req.surroundingText
				})
			});
			const data = await res.json();
			if (!data.ok) {
				reportError(
					kind === 'cv' ? 'revise-cv' : 'revise-letter',
					deskFailure(copy.rewriteFailed, data.message),
					null
				);
				return null;
			}
			reviseNotice(
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined
			);
			return data.via === 'llm' ? String(data.text ?? '') : null;
		} catch {
			reportError(kind === 'cv' ? 'revise-cv' : 'revise-letter', copy.rewriteUnreachable, null);
			return null;
		}
	}

	async function reviseLetterSelection(req: ReviseSelectionRequest) {
		return reviseSelection('letter', req);
	}

	async function reviseCvSelection(req: ReviseSelectionRequest) {
		return reviseSelection('cv', req);
	}

	async function exportLetterDocx() {
		if (!app?.letterHtml) return;
		const { downloadLetterDocx } = await import('$lib/letter/export');
		const safe = (app.label || 'cover-letter').replace(/[^\w-]+/g, '_');
		await downloadLetterDocx({ html: app.letterHtml, filename: `${safe}.docx` });
	}

	async function exportLetterPdf() {
		if (!app?.letterHtml) return;
		const { downloadLetterPdf } = await import('$lib/letter/export');
		const safe = (app.label || 'cover-letter').replace(/[^\w-]+/g, '_');
		await downloadLetterPdf({ html: app.letterHtml, filename: `${safe}.pdf` });
	}

	async function printLetter() {
		if (!app?.letterHtml) return;
		const { printLetterHtml } = await import('$lib/letter/export');
		await printLetterHtml(app.letterHtml, app.label || 'Cover letter');
	}

	async function exportCvDocx() {
		if (!app?.cvHtml) return;
		const { downloadCvDocxWithHeadings } = await import('$lib/cv/export');
		const safe = (app.label || 'cv').replace(/[^\w-]+/g, '_');
		await downloadCvDocxWithHeadings({ html: app.cvHtml, filename: `${safe}_cv.docx` });
	}

	async function exportCvPdf() {
		if (!app?.cvHtml) return;
		const { downloadCvPdf } = await import('$lib/cv/export');
		const safe = (app.label || 'cv').replace(/[^\w-]+/g, '_');
		await downloadCvPdf({ html: app.cvHtml, filename: `${safe}_cv.pdf` });
	}

	async function printCv() {
		if (!app?.cvHtml) return;
		const { printCvHtml } = await import('$lib/cv/export');
		await printCvHtml(app.cvHtml, app.label || 'CV');
	}

	function remove() {
		if (!app) return;
		if (
			!confirmInterrupt(
				'Deleting this application removes its drafts and exports from this browser.'
			)
		) {
			return;
		}
		persistDraft.cancel();
		deleteApplication(app.id);
		goto(resolve('/app'));
	}
</script>

<svelte:head>
	<title>{app?.label ?? 'Application'} — Intro</title>
</svelte:head>

{#if ready}
	<div class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
		{#if !app}
			<p class="text-ink-muted">{notice}</p>
			<a href={resolve('/app')} class="btn-secondary self-start no-underline">Back to studio</a>
		{:else}
			<div class="space-y-3">
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0 space-y-2">
						<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Application</p>
						<h1 class="font-display text-3xl font-semibold tracking-tight">{app.label}</h1>
						<p class="text-sm text-ink-muted leading-relaxed">
							{app.outputs.join(' · ')}
							{#if app.job.jobTitle || app.job.companyName}
								· {[app.job.jobTitle, app.job.companyName].filter(Boolean).join(' at ')}
							{/if}
							· {approvedFacts(app).length} approved facts
							{#if narrativeProposed}
								· {narrativeProposed} narrative to review
							{/if}
						</p>
						<nav aria-label="Application steps">
							<ol class="wizard-steps">
								<li class="wizard-steps__item" aria-current={!advanced ? 'step' : undefined}>
									<span class="wizard-steps__num">1. Facts</span>
								</li>
								<li
									class="wizard-steps__item"
									aria-current={advanced && !hasAnyDraft ? 'step' : undefined}
								>
									<span class="wizard-steps__num">2. Generate</span>
								</li>
								<li
									class="wizard-steps__item"
									aria-current={advanced && hasAnyDraft ? 'step' : undefined}
								>
									<span class="wizard-steps__num">3. Edit and export</span>
								</li>
							</ol>
						</nav>
					</div>
					<div class="desk-lang shrink-0 space-y-1.5">
						<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Language</p>
						<div class="desk-lang__choices" role="group" aria-label="Application language">
							<button
								type="button"
								class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
								aria-label="English"
								aria-pressed={lang === 'en'}
								onclick={() => setAppLang('en')}
							>
								English
							</button>
							<button
								type="button"
								class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
								aria-label="Português"
								aria-pressed={lang === 'pt'}
								onclick={() => setAppLang('pt')}
							>
								Português
							</button>
						</div>
						<p class="max-w-[14rem] text-xs text-ink-muted leading-snug">
							Applies to briefing, CV, letter, and rewrite.
						</p>
					</div>
				</div>
			</div>

			{#if notice}
				<p class="status-note" data-tone="ok" role="status">
					<span class="status-note__label">Note</span>
					{notice}
				</p>
			{/if}

			<div class="desk-panes" data-pane={advanced ? pane : 'facts'}>
				{#if advanced}
					<button type="button" class="btn-outline desk-switch" onclick={toggleDeskPane}>
						{pane === 'draft' ? copy.showFacts : copy.showDraft}
					</button>
				{/if}

				<section
					id="facts"
					class="desk-panes__support scroll-mt-24 space-y-3 border-t border-rule/70 pt-8"
					aria-labelledby="facts-heading"
				>
					<div class="space-y-1">
						<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">1 · Facts</p>
						<h2 id="facts-heading" tabindex="-1" class="font-display text-xl font-semibold">
							Company facts
						</h2>
						<p class="text-sm text-ink-muted">
							Review narrative claims before generate. Job fields are shown for context only.
							Generation uses <strong>approved</strong> narrative facts plus your profile.
						</p>
					</div>
					{#if app.job.url || app.job.source}
						<p class="text-xs text-ink-muted">
							Job source: {app.job.source}{#if app.job.url}
								·
								<a class="text-accent" href={app.job.url} target="_blank" rel="external noreferrer"
									>{app.job.url}</a
								>
							{/if}
						</p>
					{/if}
					<label class="block space-y-1.5">
						<span class="text-sm font-medium">Job title</span>
						<input
							class="field-input"
							name="jobTitle"
							bind:value={jobTitleDraft}
							oninput={() => commitJobTitle(jobTitleDraft)}
						/>
						<span class="block text-xs text-ink-muted">
							Type the role here. A fetched posting does not lock the job title.
						</span>
					</label>
					{#if !app.companyFacts.length}
						<p class="text-sm text-ink-muted border-y border-rule/50 py-4">
							No facts yet. Drafts will use your profile and the job title.
						</p>
					{:else}
						{#if factPartitions.metadata.length}
							<div class="space-y-2">
								<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
									Job fields
								</p>
								<p class="text-xs text-ink-muted">
									Extracted labels for context — not pasted into letter prose.
								</p>
								<ul class="flex flex-wrap gap-2">
									{#each factPartitions.metadata as fact (fact.id)}
										{@const meta = formatMetadataFact(fact.claim)}
										<li
											class="border border-rule/70 px-3 py-1.5 text-sm text-ink"
											title={fact.status}
										>
											<span class="text-ink-muted">{meta.label}:</span>
											{meta.value}
										</li>
									{/each}
								</ul>
							</div>
						{/if}
						{#if factPartitions.narrative.length}
							<div class="space-y-2 {factPartitions.metadata.length ? 'pt-4' : ''}">
								{#if factPartitions.metadata.length}
									<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
										Company narrative
									</p>
									<p class="text-xs text-ink-muted">
										Approve claims you trust for “why this company” and briefing.
									</p>
								{/if}
								<div class="space-y-4">
									{#each narrativeGroups as group (group.source)}
										<div class="border-y border-rule/70">
											<h3 class="py-3 font-display text-base font-semibold text-ink">
												{group.label}
												<span class="font-normal text-ink-muted">({group.facts.length})</span>
											</h3>
											<ul class="divide-y divide-rule/70">
												{#each group.facts as fact (fact.id)}
													<li class="claim-row">
														<div class="min-w-0 space-y-2">
															<p
																class="text-sm leading-relaxed text-ink"
																class:claim-clamp={claimClampsUntilWide(fact)}
															>
																{fact.claim}
															</p>
															<p class="text-xs uppercase tracking-[0.08em] text-ink-muted">
																{fact.sourceType.replace(/_/g, ' ')}
																{#if fact.via}
																	· {fact.via === 'llm' ? 'AI proposed' : 'extracted'}
																{/if}
																·
																<span
																	class={fact.status === 'approved'
																		? 'text-accent'
																		: fact.status === 'rejected'
																			? 'text-danger'
																			: ''}
																>
																	{fact.status}
																</span>
															</p>
														</div>
														<div class="claim-actions">
															<button
																type="button"
																class="btn-outline"
																aria-pressed={fact.status === 'approved'}
																onclick={() => setFactStatus(fact.id, 'approved')}
															>
																{copy.approveClaim}
															</button>
															<button
																type="button"
																class={fact.status === 'rejected'
																	? 'btn-secondary text-danger'
																	: 'btn-secondary'}
																aria-pressed={fact.status === 'rejected'}
																onclick={() => setFactStatus(fact.id, 'rejected')}
															>
																{copy.rejectClaim}
															</button>
														</div>
													</li>
												{/each}
											</ul>
										</div>
									{/each}
								</div>
							</div>
						{:else if factPartitions.metadata.length}
							<p class="pt-3 text-sm text-ink-muted">
								No narrative company claims yet. Drafts will use your profile and the job title.
							</p>
						{/if}
					{/if}
					{#if !advanced}
						<div class="flex flex-wrap items-center gap-3">
							<button
								type="button"
								class="btn-primary"
								disabled={!reviewDone}
								onclick={continueToGenerate}
							>
								{copy.continueToGenerate}
							</button>
							{#if !reviewDone}
								<p class="text-sm text-ink-muted">{copy.reviewHint}</p>
							{/if}
						</div>
					{/if}
					{#if app.companyBriefing?.summary}
						<div class="space-y-2 border-t border-rule/50 pt-4">
							<h3 class="font-display text-base font-semibold">Company briefing</h3>
							<p class="text-sm leading-relaxed text-ink">{app.companyBriefing.summary}</p>
							{#if app.companyBriefing.themes.length}
								<p class="text-xs text-ink-muted">
									Themes: {app.companyBriefing.themes.join(' · ')}
								</p>
							{/if}
						</div>
					{/if}
				</section>

				{#if advanced}
					<div class="desk-panes__primary space-y-8">
						<section
							id="generate"
							class="scroll-mt-24 space-y-6 border-t border-rule/70 pt-8"
							aria-labelledby="generate-heading"
							aria-busy={busy || busyCv}
						>
							{#if busy || busyCv}
								<BusyBar
									label={busy && busyCv
										? 'Generating…'
										: busy
											? 'Generating the letter…'
											: 'Generating the CV…'}
								/>
							{/if}
							<div class="space-y-1">
								<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
									2 · Generate
								</p>
								<h2 id="generate-heading" tabindex="-1" class="font-display text-xl font-semibold">
									Build drafts
								</h2>
								<p class="text-sm text-ink-muted">
									Pick a model, then generate in {lang.toUpperCase()}.
									{#if dualOutputs}
										CV and letter share a row on a wide window after both drafts exist.
									{/if}
								</p>
							</div>

							<div class="space-y-6">
								{#if showCv}
									<div class="min-w-0 space-y-3 border-t border-rule/40 pt-4 lg:border-t-0 lg:pt-0">
										<div class="flex flex-wrap items-baseline justify-between gap-2">
											<h3 class="font-display text-lg font-semibold">CV</h3>
											<p class="text-xs uppercase tracking-[0.1em] text-ink-muted">
												{app.cvHtml ? 'Draft ready' : 'Not generated'}
											</p>
										</div>
										<TemplatePicker
											{templates}
											selectedId={app.templateId ?? 'harvard-college'}
											onSelect={setTemplate}
											browseHref="/app/templates"
											browseLabel="Browse templates"
										/>
										<button
											type="button"
											class="btn-primary"
											bind:this={cvGenerateButton}
											disabled={busyCv || !reviewDone}
											onclick={generateCv}
										>
											{busyCv ? 'Generating…' : app.cvHtml ? 'Regenerate CV' : 'Generate CV'}
										</button>
										{#if error && errorScope === 'cv'}
											<p
												id="action-error-cv"
												tabindex="-1"
												class="status-note"
												data-tone="fail"
												role="alert"
											>
												<span class="status-note__label">Issue</span>
												{error}
											</p>
										{/if}
										{#if busyCv && cvSlow}
											<button type="button" class="btn-outline" onclick={cancelCv}>Cancel</button>
										{/if}
									</div>
								{/if}

								{#if showLetter}
									<div
										class="min-w-0 space-y-3 border-t border-rule/40 pt-4 lg:border-t-0 lg:pt-0 {showCv &&
										!dualOutputs
											? 'border-t border-rule/50 pt-6'
											: ''}"
									>
										<div class="flex flex-wrap items-baseline justify-between gap-2">
											<h3 class="font-display text-lg font-semibold">Cover letter</h3>
											<p class="text-xs uppercase tracking-[0.1em] text-ink-muted">
												{app.letterHtml ? 'Draft ready' : 'Not generated'}
											</p>
										</div>
										<LetterTemplatePicker
											templates={letterTemplates}
											selectedId={app.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID}
											onSelect={setLetterTemplate}
										/>
										<button
											type="button"
											class="btn-primary"
											bind:this={letterGenerateButton}
											disabled={busy || !reviewDone}
											onclick={generateLetter}
										>
											{busy
												? 'Generating…'
												: app.letterHtml
													? 'Regenerate letter'
													: 'Generate letter'}
										</button>
										{#if error && errorScope === 'letter'}
											<p
												id="action-error-letter"
												tabindex="-1"
												class="status-note"
												data-tone="fail"
												role="alert"
											>
												<span class="status-note__label">Issue</span>
												{error}
											</p>
										{/if}
										{#if busy && letterSlow}
											<button type="button" class="btn-outline" onclick={cancelLetter}
												>Cancel</button
											>
										{/if}
									</div>
								{/if}
							</div>
						</section>

						<section class="space-y-4 border-t border-rule/70 pt-8" aria-labelledby="edit-heading">
							<div class="space-y-1">
								<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
									3 · Edit and export
								</p>
								<h2 id="edit-heading" tabindex="-1" class="font-display text-xl font-semibold">
									Refine and download
								</h2>
								<p class="text-sm text-ink-muted">
									{#if hasAnyDraft}
										Edit the draft here. PDF and Print use the same page layout.
									{:else}
										The draft will appear in this pane after you generate it.
									{/if}
								</p>
							</div>

							<div
								class={dualOutputs && app.cvHtml && app.letterHtml ? 'draft-columns' : 'space-y-6'}
							>
								{#if showCv}
									<div class="min-w-0 space-y-3">
										<div class="flex flex-wrap items-center justify-between gap-2">
											<h3 class="font-display text-lg font-semibold">CV draft</h3>
											{#if app.cvHtml}
												<div class="flex flex-wrap gap-2">
													<button type="button" class="btn-outline text-xs" onclick={exportCvDocx}
														>DOCX</button
													>
													<button type="button" class="btn-outline text-xs" onclick={exportCvPdf}
														>PDF</button
													>
													<button type="button" class="btn-outline text-xs" onclick={printCv}
														>Print</button
													>
												</div>
											{/if}
										</div>
										{#if app.cvHtml}
											{#if cvPageWarn}
												<p class="status-note" role="status">
													<span class="status-note__label">Length</span>
													{cvPageWarn}
												</p>
											{/if}
											{#if LetterEditor}
												<LetterEditor
													html={app.cvHtml}
													onChange={onCvChange}
													{reviseEnabled}
													onReviseSelection={reviseCvSelection}
												/>
											{:else}
												<p class="text-sm text-ink-muted">Loading editor…</p>
											{/if}
											{#if error && errorScope === 'revise-cv'}
												<p
													id="action-error-revise-cv"
													tabindex="-1"
													class="status-note"
													data-tone="fail"
													role="alert"
												>
													<span class="status-note__label">Issue</span>
													{error}
												</p>
											{/if}
										{:else if busyCv}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm"
												aria-busy="true"
											>
												<BusyBar label="Generating the CV…" />
												<p class="mt-3 font-medium text-ink">Generating the CV…</p>
												<p class="mt-1 text-ink-muted">This stays here until the draft is ready.</p>
												{#if cvSlow}
													<button type="button" class="btn-outline mt-4" onclick={cancelCv}
														>Cancel</button
													>
												{/if}
											</div>
										{:else}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted"
											>
												<p class="font-medium text-ink">The CV draft will appear here</p>
												<p class="mt-1 leading-relaxed">
													It shows up after you generate the CV above. This panel stays empty until
													then.
												</p>
											</div>
										{/if}
									</div>
								{/if}

								{#if showLetter}
									<div class="min-w-0 space-y-3">
										<div class="flex flex-wrap items-center justify-between gap-2">
											<h3 class="font-display text-lg font-semibold">Letter draft</h3>
											{#if app.letterHtml}
												<div class="flex flex-wrap gap-2">
													<button
														type="button"
														class="btn-outline text-xs"
														onclick={exportLetterDocx}>DOCX</button
													>
													<button
														type="button"
														class="btn-outline text-xs"
														onclick={exportLetterPdf}>PDF</button
													>
													<button type="button" class="btn-outline text-xs" onclick={printLetter}
														>Print</button
													>
												</div>
											{/if}
										</div>
										{#if app.letterHtml}
											{#if LetterEditor}
												<LetterEditor
													html={app.letterHtml}
													onChange={onLetterChange}
													{reviseEnabled}
													onReviseSelection={reviseLetterSelection}
												/>
											{:else}
												<p class="text-sm text-ink-muted">Loading editor…</p>
											{/if}
											{#if error && errorScope === 'revise-letter'}
												<p
													id="action-error-revise-letter"
													tabindex="-1"
													class="status-note"
													data-tone="fail"
													role="alert"
												>
													<span class="status-note__label">Issue</span>
													{error}
												</p>
											{/if}
										{:else if busy}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm"
												aria-busy="true"
											>
												<BusyBar label="Generating the letter…" />
												<p class="mt-3 font-medium text-ink">Generating the letter…</p>
												<p class="mt-1 text-ink-muted">This stays here until the draft is ready.</p>
												{#if letterSlow}
													<button type="button" class="btn-outline mt-4" onclick={cancelLetter}
														>Cancel</button
													>
												{/if}
											</div>
										{:else}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted"
											>
												<p class="font-medium text-ink">The letter draft will appear here</p>
												<p class="mt-1 leading-relaxed">
													It shows up after you generate the letter above. This panel stays empty
													until then.
												</p>
											</div>
										{/if}
									</div>
								{/if}
							</div>
						</section>
					</div>
				{/if}
			</div>

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<a href={resolve('/app')} class="btn-outline no-underline">Back to studio</a>
				<button type="button" class="btn-outline text-danger" onclick={remove}>Delete</button>
			</div>
		{/if}
	</div>
{/if}
