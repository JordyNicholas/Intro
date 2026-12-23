<script lang="ts">
	import {
		isExplicitManualConnection,
		isReadyTailoringConnection
	} from '$lib/ai/draft-generation-policy';
	import { draftFailureMessage } from '$lib/ui/draft-failure-message';
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import DraftEvidenceReview from '$lib/components/DraftEvidenceReview.svelte';
	import { resolvePromptJobSpec } from '$lib/job/application-job-spec';
	import { browser } from '$app/environment';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getContext } from 'svelte';
	import type {
		Application,
		ApplicationJobSpec,
		ApplicationLang,
		FitReviewDecision,
		CompanyFact
	} from '$lib/domain/application';
	import {
		joinApplicationMeta,
		markFitCompleted,
		parseApplicationRecord,
		resolveApplicationLang
	} from '$lib/domain/application';
	import { deleteApplication, getApplication, saveApplication } from '$lib/job/store';
	import JobSpecView from '$lib/components/JobSpecView.svelte';
	import LetterProofReview from '$lib/components/LetterProofReview.svelte';
	import { sameLetterProofIntent, type LetterProofIntent } from '$lib/domain/letter-proof-intent';
	import { letterProofOptions, type LetterProofOption } from '$lib/fit/letter-proof-options';
	import FitMapView from '$lib/components/FitMapView.svelte';
	import FitWorkspaceProgress from '$lib/components/FitWorkspaceProgress.svelte';
	import {
		completeFitReview,
		decideFitRow,
		evaluateFitReview,
		getFitReview,
		prepareFitReview
	} from '$lib/fit/review';
	import {
		buildDraftApproval,
		sameDraftApproval,
		type DraftApprovalReceipt
	} from '$lib/fit/draft-approval';
	import { tailorReviseCopy } from '$lib/ui/tailor-revise-view';
	import { saveJobSpecForId } from '$lib/ui/jobspec-view';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		loadConnection,
		connectionMissingApiKey
	} from '$lib/ai/connection-store';
	import { loadApplicationProfile, loadProfile } from '$lib/profile/store';
	import { getTemplate, listTemplates } from '$lib/cv/templates';
	import type { CvTemplate } from '$lib/domain/template';
	import TailorReviseView from '$lib/components/TailorReviseView.svelte';
	import {
		DEFAULT_LETTER_TEMPLATE_ID,
		getLetterTemplate,
		listLetterTemplates,
		savePreferredLetterTemplateId
	} from '$lib/letter/templates';
	import type { LetterTemplate } from '$lib/domain/letter-template';
	import type { Profile } from '$lib/domain/profile';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { debounce } from '$lib/ux/debounce';
	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';
	import { tailorFallbackNotice, type TailorFallbackReason } from '$lib/ai/fallback-reason';
	import {
		claimClampsUntilWide,
		formatMetadataFact,
		groupNarrativeBySource,
		partitionCompanyFacts
	} from '$lib/text/claims';
	import { deskCopy, deskFailure } from '$lib/ux/desk-copy';
	import { borrowsOtherCvPassage } from '$lib/domain/cv-rewrite-scope';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { sourceTypeLabel } from '$lib/ux/source-type';
	import { applicationWithJobHints } from '$lib/job/job-url';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import {
		isGenerationErrorCode,
		runningView,
		statusMessage,
		viewFromOutcome,
		type GenerationViewModel
	} from '$lib/ui/generation-view';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import { cvLikelyOverLimit } from '$lib/cv/page-warn';
	import { CvPageLimitError, MAX_CV_PAGES } from '$lib/cv/length';
	import type { CvDraftLayout, LetterDraftLayout } from '$lib/domain/draft-layout';
	import {
		captureCvDraftLayout,
		captureLetterDraftLayout,
		recoverDraftLayouts
	} from '$lib/export/draft-layout';
	import type { Component } from 'svelte';
	import { onDestroy, tick, untrack } from 'svelte';
	import type {
		ReviseSelectionRequest,
		ReviseSelectionResult
	} from '$lib/components/LetterEditor.svelte';

	type EditorProps = {
		html: string;
		draftLayout?: CvDraftLayout | LetterDraftLayout;
		ariaLabel: string;
		lang?: 'en' | 'pt';
		reviseFieldId?: string;
		onChange?: (html: string) => void;
		onReviseSelection?: (req: ReviseSelectionRequest) => Promise<ReviseSelectionResult | null>;
		reviseEnabled?: boolean;
	};

	type ActionError = 'cv' | 'letter' | 'revise-cv' | 'revise-letter';
	type SaveState = 'idle' | 'pending' | 'saved' | 'failed';

	let app = $state<Application | null>(null);
	let profile = $state<Profile | null>(null);
	let ready = $state(false);
	let notice = $state<string | null>(null);
	let cvExportIssue = $state<{ id: string; html: string; pages?: number } | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let busyCv = $state(false);
	let letterWait: ReturnType<typeof openWait> | null = null;
	let cvWait: ReturnType<typeof openWait> | null = null;
	let cvView = $state<GenerationViewModel | null>(null);
	let letterView = $state<GenerationViewModel | null>(null);
	/** Whole-application language — briefing, CV, letter, revise. */
	let lang = $state<ApplicationLang>('en');
	let templates = $state<CvTemplate[]>([]);
	let letterTemplates = $state<LetterTemplate[]>([]);
	/** Lazy TipTap editor — prose and rewrite only. PDF and print paint the draft. */
	let LetterEditor = $state<Component<EditorProps> | null>(null);
	let editorLoading = $state(false);
	const connectionContext = getContext<AiConnectionContext>(AI_CONNECTION_CONTEXT);
	const reviseEnabled = $derived(
		isReadyTailoringConnection(connectionContext.current) &&
			!connectionMissingApiKey(connectionContext.current)
	);
	const tailoringAvailable = $derived(
		reviseEnabled || isExplicitManualConnection(connectionContext.current)
	);
	let errorScope = $state<ActionError | null>(null);
	let errorReturn = $state<HTMLButtonElement | null>(null);
	let cvGenerateButton = $state<HTMLButtonElement | null>(null);
	let letterGenerateButton = $state<HTMLButtonElement | null>(null);
	type WorkspaceSection = 'fit' | 'context' | 'draft';
	let workspaceSection = $state<WorkspaceSection>('fit');
	let workspaceMotion: Animation | undefined;
	const workspacePanes = {
		fit: 'fit-workspace-map',
		context: 'facts',
		draft: 'desk-documents'
	} as const;
	let activeDraft = $state<'cv' | 'letter'>('cv');
	let openedAppId = '';
	let jobTitleDraft = $state('');
	let jobTitleAppId = '';
	let saveState = $state<SaveState>('idle');
	let saveStatus = $state<HTMLParagraphElement | null>(null);
	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const ui = $derived(studioCopy(studioLang.current));
	const d = $derived(ui.desk);
	const copy = $derived(deskCopy(studioLang.current));
	const workspaceCopy = $derived(
		studioLang.current === 'pt'
			? {
					fit: 'Aderência',
					context: 'Contexto da empresa',
					draft: 'Rascunho',
					views: 'Áreas da candidatura',
					locked: 'Conclua a revisão de aderência antes de abrir o rascunho.',
					posting: 'Atualizar descrição da vaga',
					savePosting: 'Salvar descrição',
					staleRun: 'O rascunho não foi substituído porque a candidatura mudou.'
				}
			: {
					fit: 'Fit',
					context: 'Company context',
					draft: 'Draft',
					views: 'Application workspace',
					locked: 'Complete the Fit review before opening Draft.',
					posting: 'Update job description',
					savePosting: 'Save job description',
					staleRun: 'The draft was not replaced because the application changed.'
				}
	);
	const fitId = $derived(app?.id);
	const fitJob = $derived(app?.job);
	const fitSpec = $derived(app?.jobSpec);
	const fitBasis = $derived(
		fitId && fitJob
			? prepareFitReview({ id: fitId, job: fitJob, jobSpec: fitSpec }, profile)
			: undefined
	);
	const fitReview = $derived(fitBasis ? evaluateFitReview(fitBasis, app?.fitReview) : undefined);
	const canDraft = $derived(Boolean(fitReview?.complete && app?.outputs.length));
	const proofCopy = $derived(
		studioLang.current === 'pt'
			? {
					stale: 'Revise ou remova a evidência selecionada para a carta.',
					unavailable:
						'A evidência não pode ser incluída integralmente neste modelo. Escolha outra ou remova a seleção.',
					generated: 'Carta montada com a evidência selecionada, sem reescrita por IA.',
					assisted:
						'A IA ajustou a abertura ou o encerramento; a evidência selecionada foi preservada integralmente.'
				}
			: {
					stale: 'Review or remove the selected cover letter evidence.',
					unavailable:
						'The evidence cannot be included intact in this template. Choose another or remove the selection.',
					generated: 'Letter built with the selected evidence, without AI rewriting.',
					assisted:
						'AI tailored the opening or closing; your selected evidence was preserved verbatim.'
				}
	);
	const proofInput = $derived(
		canDraft &&
			fitReview?.rows.some(({ decision }) => decision?.disposition === 'partial') &&
			app?.outputs.includes('letter') &&
			profile &&
			loadProfile(lang)?.id === profile.id
			? {
					application: {
						id: app.id,
						job: app.job,
						jobSpec: app.jobSpec,
						fitReview: app.fitReview,
						companyFacts: app.companyFacts
					},
					profile,
					template: getLetterTemplate(app.letterTemplateId),
					lang
				}
			: null
	);
	type ProofInput = NonNullable<typeof proofInput>;
	let proofState = $state.raw<{ input: ProofInput; options: LetterProofOption[] } | null>(null);
	const proofReady = $derived(proofState?.input === proofInput ? proofState : null);
	$effect(() => {
		const input = proofInput;
		if (!input) return;
		let active = true;
		void buildDraftApproval(input.application, input.profile)
			.then((approval) => {
				if (!active) return;
				proofState = {
					input,
					options: approval.ok
						? letterProofOptions(approval.snapshot, input.profile, input.template, input.lang)
						: []
				};
			})
			.catch(() => {
				if (active) proofState = { input, options: [] };
			});
		return () => {
			active = false;
		};
	});

	let proofChoiceRevision = 0;
	async function chooseLetterProof(next: LetterProofIntent | undefined) {
		const revision = ++proofChoiceRevision;
		if (!app || !app.outputs.includes('letter')) return;
		const source = app;
		// Only select from the exact current menu. Recheck the saved inputs before
		// committing, even if a profile update has not yet triggered a window event.
		if (
			next &&
			!proofReady?.options.some(
				(option) => option.preview && sameLetterProofIntent(option.intent, next)
			)
		)
			return;
		const stored = getApplication(source.id);
		if (
			!stored ||
			JSON.stringify(parseApplicationRecord({ ...source, updatedAt: stored.updatedAt })) !==
				JSON.stringify(stored)
		) {
			notice = workspaceCopy.staleRun;
			return;
		}
		const captured = captureDraftState(source.id);
		if (next) {
			const savedProfile = loadApplicationProfile(stored);
			if (!savedProfile || loadProfile(lang)?.id !== savedProfile.id) return;
			const approval = await buildDraftApproval(stored, savedProfile).catch(() => null);
			if (revision !== proofChoiceRevision) return;
			if (
				!approval?.ok ||
				!letterProofOptions(
					approval.snapshot,
					savedProfile,
					getLetterTemplate(stored.letterTemplateId),
					lang
				).some((option) => option.preview && sameLetterProofIntent(option.intent, next))
			) {
				notice = proofCopy.stale;
				refreshProfile();
				return;
			}
		}
		if (revision !== proofChoiceRevision) return;
		if (app !== source || captureDraftState(source.id) !== captured) {
			notice = workspaceCopy.staleRun;
			return;
		}
		persist({ ...source, letterProofIntent: next });
	}

	let postingDraft = $state('');

	const persistDraft = debounce(writeToDevice, 400);

	function writeToDevice(next: Application): boolean {
		try {
			saveApplication(next);
			saveState = 'saved';
			return true;
		} catch {
			saveState = 'failed';
			return false;
		}
	}

	function retrySave() {
		if (app && writeToDevice(app)) saveStatus?.focus();
	}

	beforeNavigate((navigation) => {
		persistDraft.flush();
		if (saveState !== 'failed') return;
		if (navigation.willUnload || !confirmInterrupt(copy.unsavedDraftLeave)) navigation.cancel();
	});

	const showCv = $derived(Boolean(app?.outputs.includes('cv')));
	const showLetter = $derived(Boolean(app?.outputs.includes('letter')));
	const dualOutputs = $derived(showCv && showLetter);
	const fitOnly = $derived(Boolean(app && !showCv && !showLetter));
	const hasAnyDraft = $derived(Boolean(app?.cvHtml || app?.letterHtml));
	const draftRequirements = $derived(
		app && hasAnyDraft ? resolvePromptJobSpec(app.job, app.jobSpec).mustHave : []
	);
	const factPartitions = $derived(
		app ? partitionCompanyFacts(app.companyFacts) : { metadata: [], narrative: [] }
	);
	const narrativeProposed = $derived(
		factPartitions.narrative.filter((f) => f.status === 'proposed').length
	);
	const narrativeGroups = $derived(groupNarrativeBySource(factPartitions.narrative));
	const reviewDone = $derived(narrativeProposed === 0);
	const cvPageInput = $derived(
		app?.cvHtml &&
			app.cvDraftLayout &&
			workspaceSection === 'draft' &&
			showCv &&
			(!dualOutputs || activeDraft === 'cv')
			? { id: app.id, html: app.cvHtml, layout: app.cvDraftLayout }
			: null
	);
	type CvPageInput = NonNullable<typeof cvPageInput>;
	let cvPageCheck = $state.raw<{
		input: CvPageInput;
		pages: number | null;
		fallback: boolean;
	} | null>(null);
	const currentCvPageCheck = $derived(cvPageCheck?.input === cvPageInput ? cvPageCheck : null);

	$effect(() => {
		const input = cvPageInput;
		if (!input) return;
		let current = true;
		// Match export pagination after typing stops rather than guessing from character counts.
		const timer = setTimeout(async () => {
			try {
				const { layoutCvHtml } = await import('$lib/export/pdf');
				if (!current) return;
				const paint = await layoutCvHtml(input.html, undefined, input.layout);
				if (current) cvPageCheck = { input, pages: paint.pages.length, fallback: false };
			} catch {
				if (!current) return;
				const { html, layout } = input;
				cvPageCheck = {
					input,
					pages: null,
					fallback: cvLikelyOverLimit(html, layout.density, layout.templateId)
				};
			}
		}, 350);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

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
		const id = page.params.id;
		saveState = 'idle';
		const loaded = id ? getApplication(id) : null;
		const nextApp = loaded
			? recoverDraftLayouts(applicationWithJobHints(loaded), getTemplate)
			: null;
		if (nextApp && nextApp !== loaded) writeToDevice(nextApp);
		const nextTemplates = listTemplates();
		const nextLetterTemplates = listLetterTemplates();
		const nextProfile = loadApplicationProfile(nextApp);
		app = nextApp;
		profile = nextProfile;
		templates = nextTemplates;
		letterTemplates = nextLetterTemplates;
		if (nextApp) {
			lang = suggestLangFromApp(nextApp);
			// Pin legacy applications on first open so a later output-language change
			// cannot substitute evidence from a different profile.
			if (!nextApp.lang || (!nextApp.profileId && nextProfile)) {
				const migrated = {
					...nextApp,
					...(!nextApp.lang ? { lang, cvLang: lang, letterLang: lang } : {}),
					profileId: nextApp.profileId ?? nextProfile?.id
				};
				app = migrated;
				writeToDevice(migrated);
			}
		}
		ready = true;
		if (!nextApp) notice = untrack(() => d.notFound);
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
		if (!browser || !app || !canDraft || workspaceSection !== 'draft') return;
		if (app.cvHtml || app.letterHtml) ensureEditor();
	});

	function reportError(scope: ActionError, message: string, button: HTMLButtonElement | null) {
		errorReturn = button;
		errorScope = scope;
		error = message;
	}

	/** Drop a prior run so a new preflight / ok:false alert is not hidden by GenerationView. */
	function reportGenerateError(
		scope: 'cv' | 'letter',
		message: string,
		button: HTMLButtonElement | null
	) {
		if (scope === 'cv') cvView = null;
		else letterView = null;
		reportError(scope, message, button);
	}

	function aiErrorMessage(
		fallback: string,
		data: { message?: string; errorCode?: unknown; code?: string }
	): string {
		if (data.code === 'ai_provider_required')
			return studioLang.current === 'pt'
				? 'Conecte e verifique um provedor de IA antes de personalizar. Seu rascunho foi preservado.'
				: 'Connect and verify an AI provider before tailoring. Your saved draft was preserved.';
		if (data.code === 'ai_draft_not_generated')
			return draftFailureMessage(data.errorCode, studioLang.current);
		if (isGenerationErrorCode(data.errorCode))
			return statusMessage(data.errorCode, studioLang.current);
		return deskFailure(fallback, data.message);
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
		postingDraft = app.job.rawText;
	});

	$effect(() => {
		if (!app) return;
		if (app.id === openedAppId) return;
		openedAppId = app.id;
		workspaceSection = untrack(() =>
			page.url.hash === '#facts' ? 'context' : canDraft ? 'draft' : 'fit'
		);
		activeDraft = app.letterHtml && !app.cvHtml ? 'letter' : 'cv';
	});

	$effect(() => {
		if (!canDraft && workspaceSection === 'draft') {
			void openWorkspace('fit', 'fit-map-heading');
			cvWait?.cancel();
			letterWait?.cancel();
		}
	});

	function refreshProfile() {
		profile = loadApplicationProfile(app);
	}

	async function openWorkspace(next: WorkspaceSection, focus?: string) {
		if (next === 'draft' && !canDraft) return;
		const previous = workspaceSection;
		workspaceSection = next;
		await tick();
		if (workspaceSection !== next) return;
		if (previous !== next) {
			const order = ['fit', 'context', 'draft'];
			const surface = document.getElementById(workspacePanes[next]);
			workspaceMotion?.cancel();
			if (surface)
				workspaceMotion = enterWorkspaceSurface(
					surface,
					order.indexOf(next) < order.indexOf(previous) ? -1 : 1
				);
		}
		if (focus) document.getElementById(focus)?.focus();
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
		cvWait?.cancel();
		letterWait?.cancel();
		workspaceMotion?.cancel();
		persistDraft.flush();
	});

	function persist(next: Application) {
		persistDraft.cancel();
		app = next;
		writeToDevice(next);
	}

	function saveJobSpecFor(appId: string, jobSpec: ApplicationJobSpec) {
		saveJobSpecForId(appId, jobSpec, app, getApplication, (next) => {
			if (app?.id === next.id) persist(next);
			else saveApplication(next);
		});
	}

	function saveFitDecision(
		key: string,
		disposition: FitReviewDecision['disposition'] | '',
		note?: string
	) {
		if (!app || !fitReview) return;
		const fitReviewResult = decideFitRow(fitReview, key, disposition, note);
		if (fitReviewResult) persist({ ...app, fitReview: fitReviewResult });
	}

	function finishFitReview() {
		if (!app) return;
		const current = loadApplicationProfile(app);
		const reviewed = completeFitReview(getFitReview(app, current));
		profile = current;
		if (!reviewed) return;
		const next = markFitCompleted({ ...app, fitReview: reviewed });
		if (!writeToDevice(next)) return;
		app = next;
		if (next.outputs.length) void openWorkspace('draft', 'generate-heading');
	}

	function replacePosting() {
		if (!app || !postingDraft.trim() || postingDraft.trim() === app.job.rawText.trim()) return;
		persist({
			...app,
			job: { ...app.job, source: 'paste', rawText: postingDraft.trim(), keywords: [] },
			companyBriefing: undefined
		});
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
		persist({ ...app, templateId: id });
		notice = app.cvHtml ? d.cvModelUpdated : null;
	}

	function setLetterTemplate(id: string) {
		if (!app) return;
		if (id === (app.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID)) return;
		persist({ ...app, letterTemplateId: id });
		savePreferredLetterTemplateId(id);
		notice = app.letterHtml ? d.letterModelUpdated : null;
	}

	function setAppLang(next: ApplicationLang) {
		if (!app || next === lang) return;
		const hasDrafts = Boolean(app.cvHtml || app.letterHtml || app.companyBriefing);
		if (hasDrafts && !confirmInterrupt(d.changeLang)) {
			return;
		}
		lang = next;
		persist({
			...app,
			lang: next,
			cvLang: next,
			letterLang: next,
			letterProofIntent: app.letterProofIntent === undefined ? undefined : null,
			companyBriefing: undefined
		});
		notice = d.langSet(next.toUpperCase());
	}

	/** Capture the locally stored state separately from unsaved edits in the desk. */
	function captureDraftState(appId: string) {
		const stored = getApplication(appId);
		return JSON.stringify([stored, loadApplicationProfile(stored)]);
	}

	async function generationApprovalIsCurrent(
		receipt: DraftApprovalReceipt | undefined,
		current: Application
	) {
		const approval = await buildDraftApproval(current, loadApplicationProfile(current));
		return sameDraftApproval(receipt, approval);
	}

	async function generateLetter() {
		if (!app || busy || busyCv) return;
		const profile = loadApplicationProfile(app);
		if (!getFitReview(app, profile).complete) {
			refreshProfile();
			void openWorkspace('fit', 'fit-map-heading');
			return;
		}
		const source = app;
		const sourceLang = lang;
		const storedAtStart = captureDraftState(source.id);
		if (!profile) {
			reportGenerateError('letter', copy.importProfile, letterGenerateButton);
			return;
		}
		if (!app.outputs.includes('letter')) {
			reportGenerateError('letter', copy.noLetter, letterGenerateButton);
			return;
		}
		const storedSelection = getApplication(source.id)?.letterProofIntent;
		if (!sameLetterProofIntent(storedSelection, source.letterProofIntent)) {
			reportGenerateError('letter', proofCopy.stale, letterGenerateButton);
			return;
		}
		if (
			source.letterProofIntent === null ||
			(source.letterProofIntent && loadProfile(sourceLang)?.id !== profile.id)
		) {
			reportGenerateError('letter', proofCopy.stale, letterGenerateButton);
			return;
		}

		activeDraft = 'letter';
		busy = true;
		clearError();
		notice = null;
		letterView = runningView('tailor_letter');
		letterWait?.finish();
		letterWait = openWait();
		const signal = letterWait.signal;
		const selectedTemplateId = app.letterTemplateId;
		try {
			const connection = loadConnection();
			const res = await fetch('/api/generate/letter', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: source,
					profile,
					connection,
					lang,
					letterProofIntent: source.letterProofIntent
				}),
				signal
			});
			const data = await res.json();
			const approved =
				data.ok && app ? await generationApprovalIsCurrent(data.draftApproval, app) : false;
			signal.throwIfAborted();
			if (
				!app ||
				app.id !== source.id ||
				app.letterHtml !== source.letterHtml ||
				app.job !== source.job ||
				app.jobSpec !== source.jobSpec ||
				app.companyFacts !== source.companyFacts ||
				app.companyNotes !== source.companyNotes ||
				app.fitReview?.completedFingerprint !== source.fitReview?.completedFingerprint ||
				app.letterTemplateId !== source.letterTemplateId ||
				!sameLetterProofIntent(app.letterProofIntent, source.letterProofIntent) ||
				sourceLang !== lang ||
				!app.outputs.includes('letter') ||
				(data.ok && (!approved || captureDraftState(source.id) !== storedAtStart)) ||
				!getFitReview(app, loadApplicationProfile(app)).complete
			) {
				refreshProfile();
				letterView = null;
				notice = workspaceCopy.staleRun;
				return;
			}
			if (!data.ok) {
				reportGenerateError(
					'letter',
					data.code === 'letter_proof_stale'
						? proofCopy.stale
						: data.code === 'letter_proof_unavailable'
							? proofCopy.unavailable
							: aiErrorMessage(copy.letterFailed, data),
					letterGenerateButton
				);
				return;
			}
			if (!isExplicitManualConnection(connection) && data.via !== 'llm') {
				reportGenerateError(
					'letter',
					draftFailureMessage(data.errorCode, studioLang.current),
					letterGenerateButton
				);
				return;
			}
			if ((source.letterProofIntent !== undefined) !== (data.proofSelection?.source === 'user')) {
				reportGenerateError('letter', proofCopy.stale, letterGenerateButton);
				return;
			}

			letterView = viewFromOutcome({
				ok: true,
				via: data.via,
				errorCode: data.errorCode,
				title: d.coverLetter,
				html: data.html,
				step: 'tailor_letter',
				sections: data.sections,
				status: data.status,
				stages: data.stages
			});
			persist({
				...app,
				letterHtml: data.html,
				letterDraftLayout: captureLetterDraftLayout(
					data.html,
					getLetterTemplate(data.letterTemplateId ?? selectedTemplateId)
				),
				lang: data.lang,
				letterLang: data.lang,
				cvLang: data.lang,
				letterVia: data.via,
				letterTemplateId:
					app.letterTemplateId === selectedTemplateId
						? (data.letterTemplateId ?? selectedTemplateId)
						: app.letterTemplateId,
				companyBriefing: data.companyBriefing ?? app.companyBriefing,
				status: 'generated'
			});
			lang = data.lang;
			notice =
				data.proofSelection?.source === 'user'
					? data.via === 'llm'
						? proofCopy.assisted
						: proofCopy.generated
					: tailorFallbackNotice(
							'Letter',
							getLetterTemplate(data.letterTemplateId ?? app.letterTemplateId).name,
							data.via,
							data.fallbackReason as TailorFallbackReason | undefined,
							typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
							studioLang.current
						);
		} catch (err) {
			if (isAbortError(err)) {
				letterView = viewFromOutcome({ aborted: true, step: 'tailor_letter' });
			} else {
				reportGenerateError('letter', copy.letterUnreachable, letterGenerateButton);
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
		if (!app || busyCv || busy) return;
		const profile = loadApplicationProfile(app);
		if (!getFitReview(app, profile).complete) {
			refreshProfile();
			void openWorkspace('fit', 'fit-map-heading');
			return;
		}
		const source = app;
		const sourceLang = lang;
		const storedAtStart = captureDraftState(source.id);
		if (!profile) {
			reportGenerateError('cv', copy.importProfile, cvGenerateButton);
			return;
		}
		if (!app.outputs.includes('cv')) {
			reportGenerateError('cv', copy.noCv, cvGenerateButton);
			return;
		}
		activeDraft = 'cv';
		busyCv = true;
		clearError();
		notice = null;
		cvView = runningView();
		cvWait?.finish();
		cvWait = openWait();
		const signal = cvWait.signal;
		const selectedTemplateId = app.templateId;
		const requestedTemplate = getTemplate(selectedTemplateId);
		try {
			const connection = loadConnection();
			const res = await fetch('/api/generate/cv', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: app,
					profile,
					connection,
					templateId: selectedTemplateId,
					template: requestedTemplate,
					lang
				}),
				signal
			});
			const data = await res.json();
			const approved =
				data.ok && app ? await generationApprovalIsCurrent(data.draftApproval, app) : false;
			signal.throwIfAborted();
			if (
				!app ||
				app.id !== source.id ||
				app.cvHtml !== source.cvHtml ||
				app.job !== source.job ||
				app.jobSpec !== source.jobSpec ||
				app.companyFacts !== source.companyFacts ||
				app.companyNotes !== source.companyNotes ||
				app.fitReview?.completedFingerprint !== source.fitReview?.completedFingerprint ||
				app.templateId !== source.templateId ||
				sourceLang !== lang ||
				!app.outputs.includes('cv') ||
				(data.ok && (!approved || captureDraftState(source.id) !== storedAtStart)) ||
				!getFitReview(app, loadApplicationProfile(app)).complete
			) {
				refreshProfile();
				cvView = null;
				notice = workspaceCopy.staleRun;
				return;
			}
			if (!data.ok) {
				reportGenerateError('cv', aiErrorMessage(copy.cvFailed, data), cvGenerateButton);
				return;
			}
			if (!isExplicitManualConnection(connection) && data.via !== 'llm') {
				reportGenerateError(
					'cv',
					draftFailureMessage(data.errorCode, studioLang.current),
					cvGenerateButton
				);
				return;
			}
			cvView = viewFromOutcome({
				ok: true,
				via: data.via,
				errorCode: data.errorCode,
				title: 'CV',
				html: data.html,
				step: 'tailor_cv',
				sections: data.sections,
				status: data.status,
				stages: data.stages
			});
			persist({
				...app,
				cvHtml: data.html,
				cvDraftLayout: captureCvDraftLayout(data.html, requestedTemplate),
				lang: data.lang,
				cvLang: data.lang,
				letterLang: data.lang,
				templateId: app.templateId === selectedTemplateId ? data.templateId : app.templateId,
				companyBriefing: data.companyBriefing ?? app.companyBriefing,
				status: 'generated'
			});
			lang = data.lang;
			notice = tailorFallbackNotice(
				'CV',
				getTemplate(data.templateId).name,
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined,
				studioLang.current
			);
		} catch (err) {
			if (isAbortError(err)) {
				cvView = viewFromOutcome({ aborted: true, step: 'tailor_cv' });
			} else {
				reportGenerateError('cv', copy.cvUnreachable, cvGenerateButton);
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

	function queueDraftChange(field: 'cvHtml' | 'letterHtml', html: string) {
		if (!app || app[field] === html) return;
		const next = { ...app, [field]: html };
		app = next;
		saveState = 'pending';
		persistDraft(next);
	}

	function reviseNotice(
		via: string,
		fallbackReason: TailorFallbackReason | undefined,
		latencyMs?: number
	) {
		const latency = typeof latencyMs === 'number' ? ` · ${latencyMs}ms` : '';
		if (via === 'llm') {
			notice = d.rewriteLlm(latency);
			return;
		}
		switch (fallbackReason) {
			case 'no_provider':
				notice = d.rewriteNoProvider(latency);
				break;
			case 'ungrounded':
				notice = d.rewriteUngrounded(latency);
				break;
			case 'incomplete':
				notice = d.rewriteIncomplete(latency);
				break;
			case 'error':
				notice = d.rewriteError(latency);
				break;
			default:
				notice = d.rewriteUnchanged(latency);
		}
	}

	async function reviseSelection(
		kind: 'letter' | 'cv',
		req: ReviseSelectionRequest
	): Promise<ReviseSelectionResult | null> {
		if (!app) return null;
		const profile = loadApplicationProfile(app);
		if (!profile) {
			reportError(kind === 'cv' ? 'revise-cv' : 'revise-letter', copy.importProfile, null);
			return null;
		}
		if (!getFitReview(app, profile).complete) {
			refreshProfile();
			void openWorkspace('fit', 'fit-map-heading');
			return null;
		}
		const target = app;
		const sourceLang = lang;
		const savedAtStart = getApplication(target.id);
		const field = kind === 'cv' ? 'cvHtml' : 'letterHtml';
		// Ignore the app's own pending save, but not another edit to this document.
		const savedInput = (record: Application | null | undefined) =>
			JSON.stringify(
				record && [
					record.job,
					record.jobSpec,
					record.fitReview,
					record.companyFacts,
					record.companyBriefing,
					record.lang,
					record.templateId,
					record.letterTemplateId,
					record.outputs
				]
			);
		const liveInputAtStart = savedInput(target);
		const savedInputAtStart = savedInput(savedAtStart);
		const profileAtStart = JSON.stringify(profile);
		function isCurrent() {
			const current = app;
			if (!current || current.id !== target.id) return false;
			const saved = getApplication(target.id);
			const currentProfile = loadApplicationProfile(current);
			return (
				lang === sourceLang &&
				savedInput(current) === liveInputAtStart &&
				savedInput(saved) === savedInputAtStart &&
				(saved?.[field] === savedAtStart?.[field] || saved?.[field] === target[field]) &&
				JSON.stringify(currentProfile) === profileAtStart &&
				getFitReview(current, currentProfile).complete
			);
		}

		clearError();
		try {
			const connection = loadConnection();
			const res = await fetch('/api/revise', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: target,
					profile,
					connection,
					lang,
					documentKind: kind,
					selectedText: req.selectedText,
					action: req.action,
					surroundingText: req.surroundingText
				})
			});
			const data = await res.json();
			if (!isCurrent()) {
				notice = tailorReviseCopy(sourceLang).rewriteTargetChanged;
				return null;
			}

			if (!data.ok) {
				reportError(
					kind === 'cv' ? 'revise-cv' : 'revise-letter',
					aiErrorMessage(copy.rewriteFailed, data),
					null
				);
				return null;
			}
			if (data.via === 'llm') {
				const liveApproval = await buildDraftApproval(target, profile);
				const savedApproval = savedAtStart
					? await buildDraftApproval(savedAtStart, profile)
					: liveApproval;
				if (
					!sameDraftApproval(data.draftApproval, liveApproval) ||
					!sameDraftApproval(data.draftApproval, savedApproval) ||
					!isCurrent()
				) {
					notice = tailorReviseCopy(sourceLang).rewriteTargetChanged;
					return null;
				}
			}
			if (
				kind === 'cv' &&
				data.via === 'llm' &&
				typeof data.text === 'string' &&
				borrowsOtherCvPassage(profile, req.selectedText, data.text)
			) {
				reviseNotice('unchanged', 'ungrounded', undefined);
				return null;
			}
			reviseNotice(
				data.via,
				data.fallbackReason as TailorFallbackReason | undefined,
				typeof data.latencyMs === 'number' ? data.latencyMs : undefined
			);
			return data.via === 'llm' && typeof data.text === 'string'
				? { text: data.text, isCurrent }
				: null;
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
		await downloadLetterDocx({
			html: app.letterHtml,
			filename: `${safe}.docx`,
			layout: app.letterDraftLayout
		});
	}

	async function exportLetterPdf() {
		if (!app?.letterHtml) return;
		const { downloadLetterPdf } = await import('$lib/letter/export');
		const safe = (app.label || 'cover-letter').replace(/[^\w-]+/g, '_');
		await downloadLetterPdf({
			html: app.letterHtml,
			filename: `${safe}.pdf`,
			layout: app.letterDraftLayout
		});
	}

	async function printLetter() {
		if (!app?.letterHtml) return;
		const { printLetterHtml } = await import('$lib/letter/export');
		await printLetterHtml(app.letterHtml, app.label || d.coverLetter, app.letterDraftLayout);
	}

	async function exportCv(format: 'docx' | 'pdf' | 'print') {
		if (!app?.cvHtml) return;
		const { id, cvHtml: html, label, cvDraftLayout: layout } = app;
		cvExportIssue = null;
		try {
			const { downloadCvDocx, downloadCvPdf, printCvHtml } = await import('$lib/cv/export');
			const safe = (label || 'cv').replace(/[^\w-]+/g, '_');
			if (format === 'print') await printCvHtml(html, label || d.cv, layout);
			else if (format === 'pdf') await downloadCvPdf({ html, filename: `${safe}_cv.pdf`, layout });
			else await downloadCvDocx({ html, filename: `${safe}_cv.docx`, layout });
		} catch (error) {
			if (app?.id !== id || app.cvHtml !== html) return;
			cvExportIssue = {
				id,
				html,
				pages: error instanceof CvPageLimitError ? error.pages : undefined
			};
		}
	}

	function remove() {
		if (!app) return;
		if (!confirmInterrupt(d.deleteReason)) {
			return;
		}
		deleteApplication(app.id);
		persistDraft.cancel();
		saveState = 'idle';
		goto(resolve('/app'));
	}
</script>

<svelte:head>
	<title>{app?.label ?? d.missing} — Intro</title>
</svelte:head>

{#snippet fitMap(application: Application)}
	<FitMapView
		job={application.job}
		inkSignal
		jobSpec={application.jobSpec}
		{profile}
		lang={studioLang.current}
		applicationId={application.id}
		review={fitReview}
		onDecision={saveFitDecision}
		onComplete={finishFitReview}
	/>
{/snippet}

{#snippet letterProofReview(application: Application)}
	{#if application.outputs.includes('letter')}
		<LetterProofReview
			lang={studioLang.current}
			options={proofReady?.options ?? []}
			selection={application.letterProofIntent}
			checking={Boolean(proofInput && !proofReady)}
			onSelect={chooseLetterProof}
		/>
	{/if}
{/snippet}

<svelte:window onfocus={refreshProfile} onstorage={refreshProfile} />

{#if ready}
	<div
		class="fit-desk-shell mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6"
	>
		{#if !app}
			<p class="text-ink-muted">{notice}</p>
			<a href={resolve('/app')} class="btn-secondary self-start no-underline">{ui.backToStudio}</a>
		{:else}
			<div class="space-y-3">
				<a class="fit-desk-back" href={resolve('/app')}>← {ui.chrome.applications}</a>
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0 space-y-2">
						<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
							{d.application}
						</p>
						<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
							{app.job.jobTitle || app.label}
						</h1>
						<p class="text-sm text-ink-muted leading-relaxed">
							{joinApplicationMeta([
								app.outputs.map((item) => (item === 'letter' ? d.coverLetter : d.cv)).join(' · '),
								ui.wizard.fitMap,
								app.job.companyName
							])}
						</p>
						<FitWorkspaceProgress
							lang={studioLang.current}
							current={workspaceSection}
							{fitOnly}
							savedProfile={Boolean(profile)}
							hasTemplate={Boolean(app.templateId || app.letterTemplateId)}
							hasPosting={Boolean(app.job.rawText.trim())}
							mapReady={Boolean(fitReview?.result.ok)}
							fitReviewed={Boolean(fitReview?.complete)}
							hasDraft={hasAnyDraft && canDraft}
						/>
					</div>
					{#if !fitOnly}
						<div class="desk-lang shrink-0 space-y-1.5">
							<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
								{d.language}
							</p>
							<div class="desk-lang__choices" role="group" aria-label={d.languageGroup}>
								<button
									type="button"
									class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
									aria-label={d.englishAria}
									aria-pressed={lang === 'en'}
									onclick={() => setAppLang('en')}
								>
									{d.english}
								</button>
								<button
									type="button"
									class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
									aria-label={d.portugueseAria}
									aria-pressed={lang === 'pt'}
									onclick={() => setAppLang('pt')}
								>
									{d.portuguese}
								</button>
							</div>
							<p class="max-w-[14rem] text-xs text-ink-muted leading-snug">
								{d.languageHint}
							</p>
						</div>
					{/if}
				</div>
			</div>

			{#if notice}
				<p class="status-note" data-tone="ok" role="status">
					<span class="status-note__label">{d.note}</span>
					{notice}
				</p>
			{/if}

			{#if hasAnyDraft || saveState === 'failed'}
				<div
					class="flex-wrap items-center gap-2"
					class:flex={saveState !== 'idle'}
					hidden={saveState === 'idle'}
				>
					<p
						bind:this={saveStatus}
						data-draft-save-state={saveState}
						class="text-sm text-ink-muted"
						role="status"
						tabindex="-1"
					>
						{#if saveState === 'pending'}
							{copy.draftSaving}
						{:else if saveState === 'saved'}
							{copy.draftSaved}
						{:else if saveState === 'failed'}
							{copy.draftSaveFailed}
						{/if}
					</p>
					{#if saveState === 'failed'}
						<button type="button" class="btn-outline" onclick={retrySave}
							>{copy.retryDraftSave}</button
						>
					{/if}
				</div>
			{/if}

			<div class="fit-workspace-control">
				<div role="group" class="fit-workspace-switch" aria-label={workspaceCopy.views}>
					{#each fitOnly ? ['fit', 'context'] : ['fit', 'context', 'draft'] as section (section)}
						{@const view = section as WorkspaceSection}
						<button
							type="button"
							class={workspaceSection === view ? 'chip-btn-active' : 'chip-btn'}
							aria-pressed={workspaceSection === view}
							aria-controls={view !== 'draft' || canDraft ? workspacePanes[view] : undefined}
							aria-describedby={view === 'draft' && !canDraft ? 'fit-draft-unavailable' : undefined}
							disabled={view === 'draft' && !canDraft}
							onclick={(event) => {
								const focus =
									event.detail === 0
										? view === 'fit'
											? 'fit-map-heading'
											: view === 'context'
												? 'facts-heading'
												: (activeDraft === 'cv' ? app?.cvHtml : app?.letterHtml)
													? `${activeDraft}-draft-heading`
													: 'generate-heading'
										: undefined;
								void openWorkspace(view, focus);
							}}>{workspaceCopy[view]}</button
						>
					{/each}
				</div>
				{#if !fitOnly && !canDraft}
					<p class="fit-workspace-hint" id="fit-draft-unavailable">{workspaceCopy.locked}</p>
				{/if}
			</div>
			<div id="fit-workspace-map" class="fit-workspace-pane" hidden={workspaceSection !== 'fit'}>
				{@render fitMap(app)}
				{#if workspaceSection === 'fit'}{@render letterProofReview(app)}{/if}
			</div>

			<div>
				<section
					id="facts"
					class="fit-context-card fit-workspace-pane scroll-mt-24 space-y-3 border-t border-rule/70 pt-8"
					hidden={workspaceSection !== 'context'}
					aria-labelledby="facts-heading"
				>
					<div class="space-y-1">
						{#if !fitOnly}
							<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
								{d.factsEyebrow}
							</p>
						{/if}
						<h2 id="facts-heading" tabindex="-1" class="font-display text-xl font-semibold">
							{fitOnly ? copy.fitJobContext : d.companyFacts}
						</h2>
						{#if !fitOnly}
							<p class="text-sm text-ink-muted">
								{d.factsLead}
							</p>
						{/if}
					</div>
					{#if app.job.url || app.job.source}
						<p class="text-xs text-ink-muted">
							{d.jobSource}: {app.job.source}{#if app.job.url}
								·
								<a class="text-accent" href={app.job.url} target="_blank" rel="external noreferrer"
									>{app.job.url}</a
								>
							{/if}
						</p>
					{/if}
					<label class="block space-y-1.5">
						<span class="text-sm font-medium">{d.jobTitle}</span>
						<input
							class="field-input"
							name="jobTitle"
							bind:value={jobTitleDraft}
							oninput={() => commitJobTitle(jobTitleDraft)}
						/>
						<span class="block text-xs text-ink-muted">
							{d.jobTitleHint}
						</span>
					</label>
					<details class="space-y-3">
						<summary class="font-medium text-accent">{workspaceCopy.posting}</summary>
						<label class="block space-y-1.5">
							<span class="text-sm">{workspaceCopy.posting}</span>
							<textarea rows="5" class="field-input" bind:value={postingDraft}></textarea>
						</label>
						<button
							class="btn-outline"
							type="button"
							disabled={!postingDraft.trim() || postingDraft.trim() === app.job.rawText.trim()}
							onclick={replacePosting}
						>
							{workspaceCopy.savePosting}
						</button>
					</details>
					{#key app.id}
						<JobSpecView
							applicationId={app.id}
							job={app.job}
							jobSpec={app.jobSpec}
							lang={studioLang.current}
							onSave={(spec, id) => saveJobSpecFor(id, spec)}
						/>
					{/key}
					{#if !app.companyFacts.length && !fitOnly}
						<p class="text-sm text-ink-muted border-y border-rule/50 py-4">
							{d.noFacts}
						</p>
					{:else if app.companyFacts.length}
						{#if factPartitions.metadata.length}
							<div class="space-y-2">
								<p class="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
									{d.jobFields}
								</p>
								<p class="text-xs text-ink-muted">
									{d.jobFieldsHint}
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
										{d.narrative}
									</p>
									<p class="text-xs text-ink-muted">
										{d.narrativeHint}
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
															<p
																class="text-xs uppercase tracking-[0.08em] text-ink-muted"
																data-fact-source={fact.sourceType}
															>
																{sourceTypeLabel(fact.sourceType, studioLang.current)}
																{#if fact.via}
																	· {fact.via === 'llm' ? d.aiProposed : d.extracted}
																{/if}
																·
																<span
																	class={fact.status === 'approved'
																		? 'text-accent'
																		: fact.status === 'rejected'
																			? 'text-danger'
																			: ''}
																>
																	{fact.status === 'approved'
																		? d.factApproved
																		: fact.status === 'rejected'
																			? d.factRejected
																			: d.factProposed}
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
								{d.noNarrative}
							</p>
						{/if}
					{/if}
					{#if !reviewDone}
						<p class="text-sm text-ink-muted">
							{studioLang.current === 'pt'
								? 'Somente afirmações aprovadas entram nos documentos.'
								: 'Only approved claims can be used in the documents.'}
						</p>
					{/if}
					{#if !canDraft && !fitOnly}
						<div class="flex flex-wrap items-center gap-3">
							<button
								type="button"
								class="btn-primary"
								onclick={() => void openWorkspace('fit', 'fit-map-heading')}
							>
								{studioLang.current === 'pt' ? 'Revisar aderência' : 'Review Fit'}
							</button>
						</div>
					{/if}
					{#if app.companyBriefing?.summary}
						<div class="space-y-2 border-t border-rule/50 pt-4">
							<h3 class="font-display text-base font-semibold">{d.briefing}</h3>
							<p class="text-sm leading-relaxed text-ink">{app.companyBriefing.summary}</p>
							{#if app.companyBriefing.themes.length}
								<p class="text-xs text-ink-muted">
									{d.themes}: {app.companyBriefing.themes.join(' · ')}
								</p>
							{/if}
						</div>
					{/if}
				</section>

				{#if canDraft}
					<div
						class="fit-workspace-pane space-y-8"
						id="desk-documents"
						hidden={workspaceSection !== 'draft'}
					>
						{#if workspaceSection === 'draft'}{@render letterProofReview(app)}{/if}
						{#if !tailoringAvailable}
							<div
								class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-corner-medium)] border border-rule bg-surface p-4"
							>
								<p class="text-sm text-ink-muted">
									{studioLang.current === 'pt'
										? 'Você pode editar e exportar documentos salvos sem IA. Conecte um provedor para criar novos rascunhos personalizados.'
										: 'You can edit and export saved documents without AI. Connect a provider for new tailored drafts.'}
								</p>
								<a href={resolve('/setup/ai')} class="btn-secondary no-underline">
									{studioLang.current === 'pt' ? 'Configurar IA' : 'Configure AI'}
								</a>
							</div>
						{/if}
						<TailorReviseView
							lang={studioLang.current}
							documentLang={lang}
							{showCv}
							{showLetter}
							{dualOutputs}
							reviewDone={canDraft}
							cvHtml={app.cvHtml}
							letterHtml={app.letterHtml}
							{cvView}
							{letterView}
							{busyCv}
							busyLetter={busy}
							{error}
							{errorScope}
							{templates}
							{letterTemplates}
							selectedTemplateId={app.templateId ?? 'harvard-college'}
							selectedLetterTemplateId={app.letterTemplateId ?? DEFAULT_LETTER_TEMPLATE_ID}
							bind:cvGenerateButton
							bind:letterGenerateButton
							onSelectTemplate={setTemplate}
							onSelectLetterTemplate={setLetterTemplate}
							onGenerateCv={generateCv}
							onGenerateLetter={generateLetter}
							onCancelCv={cancelCv}
							onCancelLetter={cancelLetter}
						/>

						<section class="space-y-4 border-t border-rule/70 pt-8" aria-labelledby="edit-heading">
							<div class="space-y-1">
								<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
									{d.editEyebrow}
								</p>
								<h2 id="edit-heading" tabindex="-1" class="font-display text-xl font-semibold">
									{d.refine}
								</h2>
								<p class="text-sm text-ink-muted">
									{#if hasAnyDraft}
										{d.editReady}
									{:else}
										{d.editEmpty}
									{/if}
								</p>
							</div>

							{#if dualOutputs}
								<div class="draft-switch" role="group" aria-label={copy.chooseDraft}>
									<button
										type="button"
										class={activeDraft === 'cv' ? 'chip-btn-active' : 'chip-btn'}
										aria-controls="cv-draft-pane"
										aria-pressed={activeDraft === 'cv'}
										onclick={() => (activeDraft = 'cv')}>{d.cv}</button
									>
									<button
										type="button"
										class={activeDraft === 'letter' ? 'chip-btn-active' : 'chip-btn'}
										aria-controls="letter-draft-pane"
										aria-pressed={activeDraft === 'letter'}
										onclick={() => (activeDraft = 'letter')}>{d.coverLetter}</button
									>
								</div>
							{/if}

							<div
								class:draft-columns={dualOutputs}
								class:draft-columns--ready={dualOutputs && Boolean(app.cvHtml && app.letterHtml)}
								data-active-draft={dualOutputs ? activeDraft : undefined}
							>
								{#if showCv}
									<div id="cv-draft-pane" class="min-w-0 space-y-3" aria-busy={busyCv}>
										<div class="flex flex-wrap items-center justify-between gap-2">
											<h3
												id="cv-draft-heading"
												tabindex="-1"
												class="scroll-mt-24 font-display text-lg font-semibold"
											>
												{d.cvDraft}
											</h3>
											{#if app.cvHtml}
												<div class="flex flex-wrap gap-2">
													<button
														type="button"
														class="btn-outline text-xs"
														onclick={() => exportCv('docx')}>DOCX</button
													>
													<button
														type="button"
														class="btn-outline text-xs"
														onclick={() => exportCv('pdf')}>PDF</button
													>
													<button
														type="button"
														class="btn-outline text-xs"
														onclick={() => exportCv('print')}>{d.print}</button
													>
												</div>
											{/if}
										</div>
										{#if app.cvHtml}
											{@const currentIssue =
												cvExportIssue?.id === app.id && cvExportIssue.html === app.cvHtml
													? cvExportIssue
													: null}
											{@const measuredPages = currentIssue?.pages ?? currentCvPageCheck?.pages}
											{@const overPageLimit = measuredPages != null && measuredPages > MAX_CV_PAGES}
											{#if profile}
												<DraftEvidenceReview
													html={app.cvHtml}
													documentKind="cv"
													{profile}
													mustHave={draftRequirements}
													lang={studioLang.current}
												/>
											{/if}
											{#if busyCv}
												<BusyBar label={d.generatingCv} />
											{/if}
											{#if overPageLimit || currentCvPageCheck?.fallback}
												<p class="status-note" role={currentIssue?.pages ? 'alert' : 'status'}>
													<span class="status-note__label">{d.length}</span>
													{overPageLimit ? d.cvExportOverLimit(measuredPages) : d.cvLengthHint}
													{reviseEnabled ? d.cvLengthAiSuggestion : d.cvLengthManualSuggestion}
												</p>
											{:else if currentIssue}
												<p class="status-note" data-tone="fail" role="alert">{d.cvExportFailed}</p>
											{/if}
											{#if LetterEditor}
												<LetterEditor
													html={app.cvHtml}
													draftLayout={app.cvDraftLayout}
													ariaLabel={d.cvDraft}
													lang={studioLang.current}
													reviseFieldId="revise-selection-cv"
													onChange={(html) => queueDraftChange('cvHtml', html)}
													{reviseEnabled}
													onReviseSelection={reviseCvSelection}
												/>
											{:else}
												<p class="text-sm text-ink-muted">{d.loadingEditor}</p>
											{/if}
											{#if error && errorScope === 'revise-cv'}
												<p
													id="action-error-revise-cv"
													tabindex="-1"
													class="status-note"
													data-tone="fail"
													role="alert"
												>
													<span class="status-note__label">{ui.issue}</span>
													{error}
												</p>
											{/if}
										{:else if busyCv}
											<div class="border border-dashed border-rule/80 px-4 py-8 text-sm">
												<BusyBar label={d.generatingCv} />
												<p class="mt-3 font-medium text-ink">{d.generating}</p>
												<p class="mt-1 text-ink-muted">
													{d.cvWait}
												</p>
											</div>
										{:else}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted"
											>
												<p class="font-medium text-ink">{d.cvEmptyTitle}</p>
												<p class="mt-1 leading-relaxed">
													{d.cvEmptyBody}
												</p>
											</div>
										{/if}
									</div>
								{/if}

								{#if showLetter}
									<div id="letter-draft-pane" class="min-w-0 space-y-3" aria-busy={busy}>
										<div class="flex flex-wrap items-center justify-between gap-2">
											<h3
												id="letter-draft-heading"
												tabindex="-1"
												class="scroll-mt-24 font-display text-lg font-semibold"
											>
												{d.letterDraft}
											</h3>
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
														>{d.print}</button
													>
												</div>
											{/if}
										</div>
										{#if app.letterHtml}
											{#if profile}
												<DraftEvidenceReview
													html={app.letterHtml}
													documentKind="letter"
													{profile}
													mustHave={draftRequirements}
													lang={studioLang.current}
												/>
											{/if}
											{#if busy}
												<BusyBar label={d.generatingLetter} />
											{/if}
											{#if LetterEditor}
												<LetterEditor
													html={app.letterHtml}
													draftLayout={app.letterDraftLayout}
													ariaLabel={d.letterDraft}
													lang={studioLang.current}
													reviseFieldId="revise-selection-letter"
													onChange={(html) => queueDraftChange('letterHtml', html)}
													{reviseEnabled}
													onReviseSelection={reviseLetterSelection}
												/>
											{:else}
												<p class="text-sm text-ink-muted">{d.loadingEditor}</p>
											{/if}
											{#if error && errorScope === 'revise-letter'}
												<p
													id="action-error-revise-letter"
													tabindex="-1"
													class="status-note"
													data-tone="fail"
													role="alert"
												>
													<span class="status-note__label">{ui.issue}</span>
													{error}
												</p>
											{/if}
										{:else if busy}
											<div class="border border-dashed border-rule/80 px-4 py-8 text-sm">
												<BusyBar label={d.generatingLetter} />
												<p class="mt-3 font-medium text-ink">{d.generating}</p>
												<p class="mt-1 text-ink-muted">
													{d.letterWait}
												</p>
											</div>
										{:else}
											<div
												class="border border-dashed border-rule/80 px-4 py-8 text-sm text-ink-muted"
											>
												<p class="font-medium text-ink">{d.letterEmptyTitle}</p>
												<p class="mt-1 leading-relaxed">
													{d.letterEmptyBody}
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
				<button type="button" class="btn-outline action-danger" onclick={remove}
					><ActionIcon kind="remove" />{d.delete}</button
				>
			</div>
		{/if}
	</div>
{/if}

<style>
	.fit-desk-shell {
		background: var(--intro-studio-canvas);
		max-width: none;
		padding-inline: clamp(0.9rem, 4vw, 3.2rem);
		--font-sans: var(--intro-studio-sans);
		font-family: var(--font-sans);
	}
	.fit-desk-shell h1 {
		color: var(--intro-studio-ink);
		font: 700 clamp(1.85rem, 4.5vw, 3.25rem)/1.16 var(--intro-studio-serif);
		overflow-wrap: anywhere;
	}
	.fit-desk-back {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--intro-studio-action);
		font-weight: 600;
	}
	.fit-workspace-control {
		display: grid;
		gap: 0.35rem;
		min-width: 0;
	}
	.fit-workspace-switch {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
		min-width: 0;
	}
	.fit-workspace-hint {
		margin: 0;
		color: var(--intro-studio-muted);
		font-size: 0.875rem;
	}
	.fit-workspace-pane[hidden] {
		display: none !important;
	}
	/* Screen-only paper colors. Export uses the stored document/template layout. */
	@media screen {
		.fit-desk-shell :global(.letter-editor-surface) {
			--surface: var(--intro-fit-preview-paper);
			--ink: var(--intro-fit-preview-ink);
			--ink-muted: var(--intro-fit-preview-muted);
			--accent: var(--intro-fit-preview-link);
		}
	}
	.fit-context-card {
		padding: clamp(0.85rem, 2vw, 1.4rem);
		border: 1px solid var(--intro-studio-rule);
		border-radius: var(--md-sys-shape-corner-large);
		background: var(--intro-studio-surface);
	}
</style>
