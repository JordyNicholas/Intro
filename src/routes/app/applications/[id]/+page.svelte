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
		formatMetadataFact,
		groupNarrativeBySource,
		partitionCompanyFacts
	} from '$lib/text/claims';
	import { applicationWithJobHints } from '$lib/job/job-url';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import { cvOnePageWarn } from '$lib/cv/page-warn';
	import { paperForTemplate } from '$lib/export/paper';
	import type { Component } from 'svelte';
	import { onDestroy } from 'svelte';
	import type { ReviseSelectionRequest } from '$lib/components/LetterEditor.svelte';

	type EditorProps = {
		html: string;
		onChange?: (html: string) => void;
		onReviseSelection?: (req: ReviseSelectionRequest) => Promise<string | null>;
		reviseEnabled?: boolean;
	};

	type PreviewProps = {
		html: string;
		kind: 'cv' | 'letter';
		label: string;
		page: 'a4' | 'letter';
	};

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
	/** Lazy TipTap editor — loaded only when the user edits prose (P1). */
	let LetterEditor = $state<Component<EditorProps> | null>(null);
	let editorLoading = $state(false);
	let PaperPreview = $state<Component<PreviewProps> | null>(null);
	let editCv = $state(false);
	let editLetter = $state(false);
	let reviseEnabled = $state(false);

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
	const cvPaperKind = $derived(paperForTemplate(app?.templateId).kind);
	const letterPaperKind = $derived(
		paperForTemplate(app?.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID).kind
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
		if (!browser || !app || PaperPreview) return;
		if (!app.cvHtml && !app.letterHtml) return;
		void import('$lib/components/PaperPreview.svelte').then((mod) => {
			PaperPreview = mod.default;
		});
	});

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
		if (!reviewDone) {
			error = 'Finish the fact review before generating.';
			return;
		}
		busy = true;
		error = null;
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
				error = data.message ?? 'Generate failed.';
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
			if (!isAbortError(err)) error = 'Could not reach generate endpoint.';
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
		if (!reviewDone) {
			error = 'Finish the fact review before generating.';
			return;
		}
		busyCv = true;
		error = null;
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
				error = data.message ?? 'CV generate failed.';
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
			if (!isAbortError(err)) error = 'Could not reach CV generate endpoint.';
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
			error = 'Import a profile first (Studio → Profile).';
			return null;
		}
		error = null;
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
				error = data.message ?? 'Rewrite failed.';
				return null;
			}
			reviseNotice(
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined
			);
			return data.via === 'llm' ? String(data.text ?? '') : null;
		} catch {
			error = 'Could not reach revise endpoint.';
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
						<p class="text-xs text-ink-muted" aria-hidden="true">
							1 Facts → 2 Generate → 3 Edit & export
						</p>
					</div>
					<div class="shrink-0 space-y-1.5">
						<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Language</p>
						<div class="flex flex-wrap gap-2" role="group" aria-label="Application language">
							<button
								type="button"
								class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
								onclick={() => setAppLang('en')}
							>
								EN
							</button>
							<button
								type="button"
								class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
								onclick={() => setAppLang('pt')}
							>
								PT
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
			{#if error}
				<p class="status-note" data-tone="fail" role="alert">
					<span class="status-note__label">Issue</span>
					{error}
				</p>
			{/if}

			<section id="facts" class="scroll-mt-24 space-y-3 border-t border-rule/70 pt-8">
				<div class="space-y-1">
					<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">1 · Facts</p>
					<h2 class="font-display text-xl font-semibold">Company facts</h2>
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
				<div class="flex flex-wrap items-center gap-3">
					{#if reviewDone}
						<a class="btn-primary no-underline" href="#generate">Continue to generate</a>
					{:else}
						<button type="button" class="btn-primary" disabled>Continue to generate</button>
						<p class="text-sm text-ink-muted">
							Approve or reject each claim first. Generate stays closed until this review is done.
						</p>
					{/if}
				</div>
				{#if !app.companyFacts.length}
					<p class="text-sm text-ink-muted border-y border-rule/50 py-4">
						No facts yet — drafts will rely on profile + job title/company. You can still generate.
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
									<details class="border-y border-rule/70" open={!group.collapsed}>
										<summary class="cursor-pointer py-3 text-sm font-semibold text-ink">
											{group.label}
											<span class="font-normal text-ink-muted">({group.facts.length})</span>
										</summary>
										<ul class="divide-y divide-rule/70">
											{#each group.facts as fact (fact.id)}
												<li
													class="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
												>
													<div class="min-w-0 space-y-2">
														{#if fact.claim.length > 320 && fact.sourceType !== 'user_notes'}
															<details>
																<summary class="cursor-pointer text-sm leading-relaxed text-ink">
																	{fact.claim.slice(0, 140)}...
																</summary>
																<p class="mt-2 text-sm leading-relaxed text-ink">{fact.claim}</p>
															</details>
														{:else}
															<p class="text-sm leading-relaxed text-ink">{fact.claim}</p>
														{/if}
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
													<div class="flex shrink-0 flex-wrap gap-2">
														<button
															type="button"
															class={fact.status === 'approved' ? 'chip-btn-active' : 'chip-btn'}
															onclick={() => setFactStatus(fact.id, 'approved')}
														>
															Approve
														</button>
														<button
															type="button"
															class={fact.status === 'rejected'
																? 'chip-btn border-danger text-danger'
																: 'chip-btn'}
															onclick={() => setFactStatus(fact.id, 'rejected')}
														>
															Reject
														</button>
													</div>
												</li>
											{/each}
										</ul>
									</details>
								{/each}
							</div>
						</div>
					{:else if factPartitions.metadata.length}
						<p class="pt-3 text-sm text-ink-muted">
							No narrative company claims yet — drafts will rely on profile + job title/company.
						</p>
					{/if}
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

			<section
				id="generate"
				class="scroll-mt-24 space-y-6 border-t border-rule/70 pt-8"
				aria-busy={busy || busyCv}
				inert={!reviewDone}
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
					<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">2 · Generate</p>
					<h2 class="font-display text-xl font-semibold">Build drafts</h2>
					<p class="text-sm text-ink-muted">
						Pick a model per column, then generate in {lang.toUpperCase()}.
						{#if dualOutputs}
							Columns stay side by side on wide screens.
						{/if}
					</p>
				</div>

				<div
					class={dualOutputs ? 'grid gap-8 lg:grid-cols-2 lg:gap-10 lg:items-start' : 'space-y-6'}
				>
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
								disabled={busyCv || !reviewDone}
								onclick={generateCv}
							>
								{busyCv ? 'Generating…' : app.cvHtml ? 'Regenerate CV' : 'Generate CV'}
							</button>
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
								disabled={busy || !reviewDone}
								onclick={generateLetter}
							>
								{busy ? 'Generating…' : app.letterHtml ? 'Regenerate letter' : 'Generate letter'}
							</button>
							{#if busy && letterSlow}
								<button type="button" class="btn-outline" onclick={cancelLetter}>Cancel</button>
							{/if}
						</div>
					{/if}
				</div>
			</section>

			<section class="space-y-4 border-t border-rule/70 pt-8">
				<div class="space-y-1">
					<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
						3 · Edit & export
					</p>
					<h2 class="font-display text-xl font-semibold">Refine and download</h2>
					<p class="text-sm text-ink-muted">
						{#if hasAnyDraft}
							The sheet is the print preview. PDF download uses that page. Edit prose when you need
							to change a sentence.
						{:else}
							Generate a draft above to unlock the preview and export for that column.
						{/if}
					</p>
				</div>

				<div
					class={dualOutputs ? 'grid gap-8 lg:grid-cols-2 lg:gap-10 lg:items-start' : 'space-y-6'}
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
								{#if PaperPreview}
									<PaperPreview
										html={app.cvHtml}
										kind="cv"
										label="CV print preview"
										page={cvPaperKind}
									/>
								{:else}
									<div class="paper-desk" data-paper={cvPaperKind} aria-label="CV print preview">
										<div class="paper-sheet-frame"></div>
									</div>
								{/if}
								<button
									type="button"
									class="btn-outline text-xs"
									aria-expanded={editCv}
									onclick={() => {
										editCv = !editCv;
										if (editCv) ensureEditor();
									}}
								>
									{editCv ? 'Close editor' : 'Edit prose'}
								</button>
								{#if editCv}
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
								{/if}
							{:else if busyCv}
								<div class="border border-dashed border-rule/80 px-4 py-8 text-sm" aria-busy="true">
									<BusyBar label="Generating the CV…" />
									<p class="mt-3 font-medium text-ink">Generating the CV…</p>
									<p class="mt-1 text-ink-muted">This stays here until the draft is ready.</p>
									{#if cvSlow}
										<button type="button" class="btn-outline mt-4" onclick={cancelCv}>Cancel</button
										>
									{/if}
								</div>
							{:else}
								<div class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted">
									<p class="font-medium text-ink">No CV draft yet</p>
									<p class="mt-1 leading-relaxed">
										Choose a model in the CV column above, then Generate. Export appears here after
										the first draft.
									</p>
									<button
										type="button"
										class="btn-outline mt-4"
										disabled={busyCv || !reviewDone}
										onclick={generateCv}
									>
										Generate CV now
									</button>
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
										<button type="button" class="btn-outline text-xs" onclick={exportLetterDocx}
											>DOCX</button
										>
										<button type="button" class="btn-outline text-xs" onclick={exportLetterPdf}
											>PDF</button
										>
										<button type="button" class="btn-outline text-xs" onclick={printLetter}
											>Print</button
										>
									</div>
								{/if}
							</div>
							{#if app.letterHtml}
								{#if PaperPreview}
									<PaperPreview
										html={app.letterHtml}
										kind="letter"
										label="Letter print preview"
										page={letterPaperKind}
									/>
								{:else}
									<div
										class="paper-desk"
										data-paper={letterPaperKind}
										aria-label="Letter print preview"
									>
										<div class="paper-sheet-frame"></div>
									</div>
								{/if}
								<button
									type="button"
									class="btn-outline text-xs"
									aria-expanded={editLetter}
									onclick={() => {
										editLetter = !editLetter;
										if (editLetter) ensureEditor();
									}}
								>
									{editLetter ? 'Close editor' : 'Edit prose'}
								</button>
								{#if editLetter}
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
								{/if}
							{:else if busy}
								<div class="border border-dashed border-rule/80 px-4 py-8 text-sm" aria-busy="true">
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
								<div class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted">
									<p class="font-medium text-ink">No letter draft yet</p>
									<p class="mt-1 leading-relaxed">
										Choose a model in the letter column above, then Generate. Export appears here
										after the first draft.
									</p>
									<button
										type="button"
										class="btn-outline mt-4"
										disabled={busy || !reviewDone}
										onclick={generateLetter}
									>
										Generate letter now
									</button>
								</div>
							{/if}
						</div>
					{/if}
				</div>
			</section>

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<a href={resolve('/app')} class="btn-outline no-underline">Back to studio</a>
				<button type="button" class="btn-outline text-danger" onclick={remove}>Delete</button>
			</div>
		{/if}
	</div>
{/if}
