<script lang="ts">
	import { DOCUMENT_BYTE_LIMIT } from '$lib/profile/document-limits';
	import DatePicker from '$lib/components/ui/DatePicker.svelte';
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import ProfilePhoneField from '$lib/components/profile/ProfilePhoneField.svelte';
	import ProfileLocationField from '$lib/components/profile/ProfileLocationField.svelte';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getContext, onMount, tick } from 'svelte';
	import type {
		Profile,
		ProfileEntryDetail,
		ProfileEntryKind,
		ProfileReviewSection
	} from '$lib/domain/profile';
	import {
		loadProfile,
		saveProfile,
		clearProfile,
		loadLegacyProfile,
		profileSnapshot
	} from '$lib/profile/store';
	import { mergeProfiles } from '$lib/profile/merge';
	import {
		previewLinkedInDateReview,
		resolveLinkedInDateReview,
		type LinkedInDateReview,
		type LinkedInDateChoice
	} from '$lib/profile/linkedin-date-review';
	import { resolveProfileReviewOrder } from '$lib/profile/review-order';
	import { prefersReducedMotion } from '$lib/ux/motion';
	import { confirmInterrupt } from '$lib/ux/confirm-interrupt';
	import { showNotice } from '$lib/ux/notice';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { isAbortError, openWait } from '$lib/ux/wait-signal';
	import BusyBar from '$lib/components/BusyBar.svelte';
	import ProfileEntryEditor from '$lib/components/profile/ProfileEntryEditor.svelte';
	import CertificationEditor from '$lib/components/profile/CertificationEditor.svelte';
	import CvPasteEditor from '$lib/components/profile/CvPasteEditor.svelte';
	import ExperienceBullets from '$lib/components/profile/ExperienceBullets.svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { PROFILE_HYDRATED_EVENT } from '$lib/profile/slots';
	import { detectMappedProfileLanguage } from '$lib/profile/import-language';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		connectionMissingApiKey,
		loadConnection
	} from '$lib/ai/connection-store';
	import { johnDoeSampleProfile } from '$lib/cv/sample-profile';
	import { cryptoRandomId } from '$lib/domain/profile';

	type BusyAction = 'file' | 'file-li' | 'url' | 'paste-cv' | 'paste-li' | null;
	type Panel = 'import' | 'review' | 'date-review';

	let profile = $state<Profile | null>(null);
	let legacyProfile = $state<Profile | null>(null);
	type ImportIssue = {
		action: NonNullable<BusyAction>;
		detected: ApplicationLang | 'mixed' | 'unknown';
		retry: () => Promise<void>;
	};
	let languageIssue = $state.raw<ImportIssue | null>(null);
	let queuedImport = $state.raw<ImportIssue | null>(null);
	let activeLang: ApplicationLang | undefined;

	function languageName(lang: ApplicationLang, localized: ApplicationLang = studioLang.current) {
		return lang === 'pt'
			? localized === 'pt'
				? 'Português (Brasil)'
				: 'Portuguese (Brazil)'
			: localized === 'pt'
				? 'Inglês'
				: 'English';
	}

	function handleLanguageIssue(
		action: NonNullable<BusyAction>,
		result: { code?: string; detectedLanguage?: string },
		retry: () => Promise<void>
	) {
		const detected = result.detectedLanguage;
		if (
			!result.code?.startsWith('profile_language_') ||
			(detected !== 'en' && detected !== 'pt' && detected !== 'mixed' && detected !== 'unknown')
		)
			return false;
		languageIssue = { action, detected, retry };
		void tick().then(() => document.getElementById('profile-language-blocker')?.focus());
		return true;
	}

	async function switchForImport(issue: ImportIssue) {
		if (issue.detected !== 'en' && issue.detected !== 'pt') return;
		queuedImport = issue;
		studioLang.current = issue.detected;
		await tick();
		document.getElementById('profile-language-ready')?.focus();
	}

	function dismissLanguageIssue(issue: ImportIssue, reselect = false) {
		languageIssue = null;
		queuedImport = null;
		const input =
			issue.action === 'file' ? fileInput : issue.action === 'file-li' ? liFileInput : null;
		if (reselect && input) input.click();
		else focusImportControl(issue.action);
	}

	function downloadLegacyProfile() {
		if (!legacyProfile) return;
		const link = document.createElement('a');
		const objectUrl = URL.createObjectURL(
			new Blob([JSON.stringify(legacyProfile, null, 2)], { type: 'application/json' })
		);
		link.href = objectUrl;
		link.download = 'intro-previous-profile.json';
		link.click();
		setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
	}
	let invalidLink = $state(false);
	let busyAction = $state<BusyAction>(null);
	let error = $state<string | null>(null);
	let errorOn = $state<BusyAction>(null);

	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const connectionContext = getContext<AiConnectionContext>(AI_CONNECTION_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.profile);
	const pt = $derived(studioLang.current === 'pt');
	const reviewOrder = $derived(resolveProfileReviewOrder(profile?.rawSources ?? []));
	let activeSection = $state<ProfileReviewSection>();
	const sectionNames = $derived({
		identity: pt ? 'Dados de contato' : 'Contact details',
		summary: t.summary,
		experience: pt ? 'Experiência' : 'Experience',
		education: pt ? 'Formação' : 'Education',
		skills: pt ? 'Competências' : 'Skills',
		languages: pt ? 'Idiomas' : 'Languages',
		certifications: t.certs,
		links: t.links
	} satisfies Record<ProfileReviewSection, string>);

	function jumpToSection(event: MouseEvent, section: ProfileReviewSection) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const target = document.getElementById(`profile-review-${section}`);
		if (!target) return;
		event.preventDefault();
		activeSection = section;
		target.focus({ preventScroll: true });
		target.scrollIntoView({
			block: 'start',
			behavior: prefersReducedMotion() ? 'instant' : 'smooth'
		});
	}
	let fileInput = $state<HTMLInputElement | null>(null);
	let liFileInput = $state<HTMLInputElement | null>(null);
	let cvPasteButton = $state<HTMLButtonElement | null>(null);
	let urlButton = $state<HTMLButtonElement | null>(null);
	let liPasteButton = $state<HTMLButtonElement | null>(null);
	let pasteCvText = $state('');
	let pasteCvHtml = $state('');
	let pasteLiText = $state('');
	let url = $state('');
	let fileName = $state<string | null>(null);
	let liFileName = $state<string | null>(null);
	let assist = $state(false);
	let canAssist = $state(false);
	let panel = $state<Panel>('import');
	let pendingDateReview = $state.raw<LinkedInDateReview | null>(null);
	let dateReviewLang: ApplicationLang | undefined;
	let dateChoices = $state<Array<LinkedInDateChoice | undefined>>([]);
	let staleDateReview = $state(false);
	let savedProfileSnapshot: string | null;
	let dateReviewHeading = $state<HTMLHeadingElement>();
	let reviewTabButton = $state<HTMLButtonElement>();
	const allDatesChosen = $derived(
		pendingDateReview?.conflicts.every((_, index) => dateChoices[index] !== undefined) ?? false
	);
	let paneSurface = $state<HTMLElement>();
	let lastPanel: Panel | undefined;

	$effect(() => {
		const current = panel;
		const previous = lastPanel;
		const surface = paneSurface;
		lastPanel = current;
		if (surface && previous && current !== previous) {
			const animation = enterWorkspaceSurface(surface, current === 'import' ? -1 : 1);
			return () => animation?.cancel();
		}
	});

	let importSlow = $state(false);
	let importWait: ReturnType<typeof openWait> | null = null;

	const returnTo = $derived(page.url.searchParams.get('return'));
	const busy = $derived(busyAction !== null);
	const cvBusy = $derived(busyAction === 'file' || busyAction === 'paste-cv');
	const liBusy = $derived(
		busyAction === 'file-li' || busyAction === 'url' || busyAction === 'paste-li'
	);

	function focusImportControl(action: BusyAction) {
		const target =
			action === 'file'
				? fileInput
				: action === 'file-li'
					? liFileInput
					: action === 'paste-cv'
						? cvPasteButton
						: action === 'url'
							? urlButton
							: action === 'paste-li'
								? liPasteButton
								: null;
		queueMicrotask(() => target?.focus());
	}

	function failImport(action: Exclude<BusyAction, null>, message: string) {
		errorOn = action;
		error = message;
		queueMicrotask(() => document.getElementById('import-action-error')?.focus());
	}

	function dismissImportError(next: BusyAction) {
		languageIssue = null;
		queuedImport = null;
		const previous = errorOn;
		const hadError = Boolean(error);
		error = null;
		errorOn = null;
		if (hadError && previous && previous === next) focusImportControl(previous);
	}

	function openLanguageProfile(lang: ApplicationLang, forceImport = false) {
		profile = loadProfile(lang);
		savedProfileSnapshot = profileSnapshot(lang);
		legacyProfile = loadLegacyProfile();
		panel = profile && !forceImport ? 'review' : 'import';
	}

	$effect(() => {
		if (!browser) return;
		const lang = studioLang.current;
		if (activeLang !== lang) {
			activeLang = lang;
			importWait?.cancel();
			const pending = queuedImport?.detected === lang;
			if (!pending) queuedImport = null;
			languageIssue = null;
			pendingDateReview = null;
			dateChoices = [];
			staleDateReview = false;
			error = null;
			errorOn = null;
			fileName = null;
			liFileName = null;
			pasteCvText = '';
			pasteCvHtml = '';
			pasteLiText = '';
			url = '';
			invalidLink = false;
			openLanguageProfile(lang, pending);
		}
		const connection = connectionContext.current;
		canAssist = Boolean(
			connection && connection.status === 'ready' && !connectionMissingApiKey(connection)
		);
		if (!canAssist) assist = false;
	});

	onMount(() => {
		const hydrate = () => {
			const lang = studioLang.current;
			legacyProfile = loadLegacyProfile();
			if (!profile && !busy) openLanguageProfile(lang, queuedImport !== null);
		};
		window.addEventListener(PROFILE_HYDRATED_EVENT, hydrate);
		return () => window.removeEventListener(PROFILE_HYDRATED_EVENT, hydrate);
	});

	function persistProfile(next: Profile) {
		const lang = studioLang.current;
		saveProfile(next, lang);
		savedProfileSnapshot = profileSnapshot(lang);
	}

	function applyIncoming(incoming: Profile, message: string, tone: 'ok' | 'caution' = 'ok') {
		commitImport(mergeProfiles(profile, incoming), message, tone);
	}

	function commitImport(next: Profile, message: string, tone: 'ok' | 'caution' = 'ok') {
		persistProfile(next);
		profile = next;
		showNotice({
			tone,
			label: tone === 'caution' ? copy.caution : copy.updated,
			message,
			persist: tone === 'caution'
		});
		activeSection = undefined;
		panel = 'review';
	}

	async function beginDateReview(preview: LinkedInDateReview) {
		dateReviewLang = studioLang.current;
		dateChoices = preview.conflicts.map(() => undefined);
		staleDateReview = false;
		pendingDateReview = preview;
		panel = 'date-review';
		await tick();
		dateReviewHeading?.focus();
	}

	async function discardDateReview() {
		pendingDateReview = null;
		dateChoices = [];
		liFileName = null;
		panel = 'review';
		await tick();
		reviewTabButton?.focus();
	}

	async function applyDateReview(event: SubmitEvent) {
		event.preventDefault();
		if (
			!pendingDateReview ||
			!allDatesChosen ||
			staleDateReview ||
			dateReviewLang !== studioLang.current
		)
			return;
		const resolved = resolveLinkedInDateReview(pendingDateReview, dateChoices);
		if (!resolved || profileSnapshot(studioLang.current) !== savedProfileSnapshot) {
			staleDateReview = true;
			return;
		}
		commitImport(resolved, t.mergedLinkedInPdf(true));
		pendingDateReview = null;
		dateChoices = [];
		await tick();
		reviewTabButton?.focus();
	}

	function beginImport(): AbortSignal {
		importWait?.finish();
		importWait = openWait((slow) => {
			importSlow = slow;
		});
		return importWait.signal;
	}

	function endImport() {
		importWait?.finish();
		importWait = null;
	}

	function cancelImport() {
		importWait?.cancel();
	}

	async function ingestFile(file: File, source: 'cv' | 'linkedin') {
		const action = source === 'linkedin' ? 'file-li' : 'file';
		dismissImportError(action);
		if (file.size > DOCUMENT_BYTE_LIMIT) {
			failImport(action, copy.documentImport.document_too_large);
			return;
		}
		const targetLang = studioLang.current;
		const startingProfile = profileSnapshot(targetLang);
		busyAction = action;
		if (source === 'linkedin') liFileName = file.name;
		else fileName = file.name;
		const signal = beginImport();
		try {
			const body = new FormData();
			body.set('file', file);
			body.set('source', source);
			body.set('profileLang', targetLang);
			body.set('lang', targetLang);
			if (assist) {
				body.set('assist', 'true');
				const connection = loadConnection();
				if (connection) body.set('connection', JSON.stringify(connection));
			}
			const res = await fetch('/api/profile/ingest-file', { method: 'POST', body, signal });
			const data = await res
				.json()
				.catch(() =>
					res.status === 413
						? { ok: false, code: 'document_transport_limit' }
						: Promise.reject(new Error('Upload response not JSON'))
				);
			if (signal.aborted || studioLang.current !== targetLang) return;
			if (!data.ok) {
				if (handleLanguageIssue(action, data, () => ingestFile(file, source))) return;
				if (res.status === 413 && data.code !== 'document_too_large')
					data.code = 'document_transport_limit';
				failImport(
					action,
					copy.documentImport[data.code as keyof typeof copy.documentImport] ??
						data.message ??
						t.uploadFailed
				);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			const had = Boolean(profile);
			const linkedInPdf = data.parser === 'linkedin-pdf';
			const message = linkedInPdf
				? t.mergedLinkedInPdf(had)
				: source === 'linkedin'
					? t.mergedGeneralOnLinkedIn(file.name, had)
					: t.mergedCv(file.name, had);
			if (!canApplyImport(action, targetLang, startingProfile)) return;
			const incoming = data.profile as Profile;
			// Only offer dates from the dedicated reader, not AI-normalized suggestions.
			if (linkedInPdf && data.via === 'deterministic') {
				const preview = previewLinkedInDateReview(profile, incoming, 'linkedin-pdf');
				if (preview.conflicts.length) await beginDateReview(preview);
				else commitImport(preview.profile, message);
			} else {
				applyIncoming(incoming, `${message}${viaNote}`);
			}
		} catch (err) {
			if (!isAbortError(err)) failImport(action, t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	async function onFileChange(event: Event, source: 'cv' | 'linkedin') {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (file) await ingestFile(file, source);
		input.value = '';
	}

	function canApplyImport(
		action: NonNullable<BusyAction>,
		lang: ApplicationLang,
		expected: string | null
	) {
		if (profileSnapshot(lang) === expected) return true;
		openLanguageProfile(lang, true);
		failImport(
			action,
			lang === 'pt'
				? 'O perfil mudou durante a importação. Tente novamente.'
				: 'The profile changed during import. Please try again.'
		);
		return false;
	}

	async function ingestPaste(
		kind: 'cv' | 'linkedin',
		text = kind === 'cv' ? pasteCvText : pasteLiText
	) {
		const targetLang = studioLang.current;
		const startingProfile = profileSnapshot(targetLang);
		const action = kind === 'cv' ? 'paste-cv' : 'paste-li';
		busyAction = action;
		dismissImportError(action);
		const signal = beginImport();
		try {
			const res = await fetch('/api/profile/ingest-paste', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					text,
					source: kind,
					assist,
					lang: targetLang,
					profileLang: targetLang,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (signal.aborted || studioLang.current !== targetLang) return;
			if (!data.ok) {
				if (handleLanguageIssue(action, data, () => ingestPaste(kind, text))) return;
				failImport(action, data.message ?? t.pasteFailed);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			if (!canApplyImport(action, targetLang, startingProfile)) return;
			const label = kind === 'cv' ? t.cvPaste : t.liPaste;
			applyIncoming(data.profile as Profile, `${t.mergedPaste(label, Boolean(profile))}${viaNote}`);
		} catch (err) {
			if (!isAbortError(err)) failImport(action, t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	async function ingestUrl(sourceUrl = url) {
		const targetLang = studioLang.current;
		const startingProfile = profileSnapshot(targetLang);
		busyAction = 'url';
		dismissImportError('url');
		const signal = beginImport();
		try {
			const res = await fetch('/api/profile/ingest-url', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				signal,
				body: JSON.stringify({
					url: sourceUrl,
					assist,
					lang: targetLang,
					profileLang: targetLang,
					connection: assist ? loadConnection() : null
				})
			});
			const data = await res.json();
			if (signal.aborted || studioLang.current !== targetLang) return;
			if (!data.ok) {
				if (handleLanguageIssue('url', data, () => ingestUrl(sourceUrl))) return;
				failImport(
					'url',
					data.code === 'blocked_url'
						? t.urlBlocked
						: data.code === 'public_proxy_unavailable'
							? t.urlProxy
							: data.code === 'response_too_large'
								? t.urlTooLarge
								: data.code === 'timeout'
									? t.urlTimeout
									: (data.message ?? t.urlFailed)
				);
				return;
			}
			const viaNote = data.via === 'llm' ? t.aiRefined : '';
			if (!canApplyImport('url', targetLang, startingProfile)) return;
			const bestEffort = data.warning === 'url_best_effort';
			applyIncoming(
				data.profile as Profile,
				`${bestEffort ? t.urlBestEffort : t.mergedUrl(Boolean(profile))}${viaNote}`,
				bestEffort ? 'caution' : 'ok'
			);
		} catch (err) {
			if (!isAbortError(err)) failImport('url', t.ingestUnreachable);
		} finally {
			endImport();
			busyAction = null;
		}
	}

	function updateEntries(kind: ProfileEntryKind, entries: string[], details: ProfileEntryDetail[]) {
		if (!profile) return;
		profile[kind] = entries;
		profile.entryDetails = { ...profile.entryDetails, [kind]: details };
	}

	function persistEdits() {
		if (!profile || invalidLink) return;
		const detected = detectMappedProfileLanguage(profile);
		if (detected !== 'unknown' && detected !== studioLang.current) {
			showNotice({
				tone: 'fail',
				label: t.importIssue,
				message: pt
					? 'Use apenas português nos textos deste perfil. Nada foi salvo.'
					: 'Use only English in this profile’s prose. Nothing was saved.',
				persist: true
			});
			return;
		}
		persistProfile(profile);
		if (returnTo === '/app/applications/new') {
			void goto(resolve('/app/applications/new'));
			return;
		}
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.profileSaved,
			localize: (c) => ({ label: c.updated, message: c.profile.profileSaved })
		});
	}

	function resetProfile() {
		if (!confirmInterrupt(t.clearReason)) return;
		clearProfile(studioLang.current);
		savedProfileSnapshot = profileSnapshot(studioLang.current);
		profile = null;
		invalidLink = false;
		fileName = null;
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.profileCleared,
			localize: (c) => ({ label: c.updated, message: c.profile.profileCleared })
		});
		error = null;
		errorOn = null;
		panel = 'import';
	}

	function loadSampleProfile() {
		if (profile && !confirmInterrupt(t.sampleReason)) return;
		const sample = johnDoeSampleProfile(studioLang.current);
		profile = { ...sample, id: cryptoRandomId(), updatedAt: new Date().toISOString() };
		persistProfile(profile);
		panel = 'review';
		showNotice({
			tone: 'ok',
			label: copy.updated,
			message: t.sampleLoaded,
			localize: (c) => ({ label: c.updated, message: c.profile.sampleLoaded })
		});
		error = null;
		errorOn = null;
		fileName = null;
	}

	function addEducation() {
		if (!profile) return;
		profile.education = [
			...profile.education,
			{ id: cryptoRandomId(), school: '', degree: '', details: [] }
		];
	}

	function removeEducation(id: string) {
		if (!profile) return;
		profile.education = profile.education.filter((e) => e.id !== id);
	}
</script>

<svelte:head>
	<title>{t.title}</title>
</svelte:head>

<div class="studio-entry flex max-w-[88rem] flex-1 flex-col gap-8">
	<div class="space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
			{t.eyebrow} · {languageName(studioLang.current)}
		</p>
		<h1 class="font-display text-3xl font-semibold tracking-tight" data-notice-focus>
			{profile?.identity.fullName?.trim() || (profile ? copy.home.unnamed : copy.home.noProfile)}
		</h1>
		<p class="max-w-3xl text-ink-muted leading-relaxed">
			{#if panel === 'import'}
				{t.importLead}
			{:else}
				{t.reviewLead}
			{/if}
		</p>
		{#if legacyProfile}
			<div class="status-note" data-tone="caution">
				<p>
					{pt
						? 'Seu perfil anterior foi preservado e não é combinado com os perfis por idioma.'
						: 'Your previous profile was preserved and is not merged into either language profile.'}
				</p>
				<button type="button" class="btn-outline mt-2" onclick={downloadLegacyProfile}>
					{pt ? 'Baixar perfil anterior' : 'Download previous profile'}
				</button>
			</div>
		{/if}

		{#if returnTo === '/app/applications/new'}
			<p class="status-note" data-tone="ok" role="status">
				<span class="status-note__label">{t.neededLabel}</span>
				{t.neededBody}
			</p>
		{/if}
	</div>

	{#if profile && panel !== 'date-review'}
		<div
			class="flex flex-wrap gap-2 border-b border-rule/70 pb-1"
			role="group"
			aria-label={t.panelsAria}
		>
			<button
				type="button"
				aria-controls="profile-content"
				aria-pressed={panel === 'import'}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'import'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'import')}
			>
				{t.importTab}
			</button>
			<button
				type="button"
				aria-controls="profile-content"
				aria-pressed={panel === 'review'}
				bind:this={reviewTabButton}
				class="border-0 border-b-2 bg-transparent px-1 py-2 text-sm {panel === 'review'
					? 'border-b-accent font-medium text-ink'
					: 'border-b-transparent text-ink-muted hover:text-ink'}"
				onclick={() => (panel = 'review')}
			>
				{t.reviewTab}
			</button>
		</div>
	{/if}

	<div id="profile-content" class="space-y-6" bind:this={paneSurface}>
		{#if panel === 'import'}
			{#if languageIssue}
				{@const issue = languageIssue}
				<div
					id="profile-language-blocker"
					class="status-note"
					data-tone="fail"
					tabindex="-1"
					role="alert"
				>
					<p class="font-semibold">
						{#if issue.detected === 'en' || issue.detected === 'pt'}
							{pt
								? `Este conteúdo está em ${languageName(issue.detected)}.`
								: `This content is in ${languageName(issue.detected)}.`}
						{:else if issue.detected === 'mixed'}
							{pt
								? 'Este conteúdo mistura inglês e português.'
								: 'This content mixes English and Portuguese.'}
						{:else}
							{pt ? 'Não foi possível confirmar o idioma.' : 'Intro couldn’t confirm the language.'}
						{/if}
					</p>
					<p>
						{pt ? 'Nada foi salvo.' : 'Nothing was saved.'}
						{#if issue.detected === 'en' || issue.detected === 'pt'}
							{pt
								? `O perfil ativo está em ${languageName(studioLang.current)}.`
								: `Your active profile is in ${languageName(studioLang.current)}.`}
						{:else}
							{pt
								? 'Escolha uma versão em um só idioma, com texto suficiente para identificá-lo.'
								: 'Choose a single-language version with enough readable text to identify its language.'}
						{/if}
					</p>
					<div class="mt-2 flex flex-wrap gap-2">
						{#if issue.detected === 'en' || issue.detected === 'pt'}
							<button
								type="button"
								class="btn-primary"
								disabled={busy}
								onclick={() => switchForImport(issue)}
							>
								{pt
									? `Mudar para ${languageName(issue.detected)} e revisar`
									: `Switch to ${languageName(issue.detected)} and review`}
							</button>
						{/if}
						<button
							type="button"
							class="btn-outline"
							onclick={() => dismissLanguageIssue(issue, true)}
						>
							{issue.action === 'file' || issue.action === 'file-li'
								? pt
									? 'Escolher outro arquivo'
									: 'Choose another file'
								: pt
									? 'Editar fonte'
									: 'Edit source'}
						</button>
					</div>
				</div>
			{:else if queuedImport}
				{@const issue = queuedImport}
				<div
					id="profile-language-ready"
					class="status-note"
					data-tone="ok"
					tabindex="-1"
					role="status"
				>
					<p>
						{pt
							? 'A fonte está pronta para importar neste perfil. Nada foi salvo.'
							: 'The source is ready to import into this profile. Nothing was saved.'}
					</p>
					<div class="mt-2 flex flex-wrap gap-2">
						<button type="button" class="btn-primary" disabled={busy} onclick={() => issue.retry()}>
							{pt ? 'Importar neste perfil' : 'Import into this profile'}
						</button>
						<button type="button" class="btn-outline" onclick={() => dismissLanguageIssue(issue)}
							>{copy.cancel}</button
						>
					</div>
				</div>
			{/if}

			<section class="space-y-6">
				<label class="flex items-start gap-3 text-sm text-ink">
					<input type="checkbox" class="mt-1" bind:checked={assist} disabled={!canAssist || busy} />
					<span>
						{t.assist}
						<span class="block text-ink-muted">
							{#if canAssist}
								{t.assistOn}
							{:else}
								{t.assistOff}
							{/if}
						</span>
					</span>
				</label>

				<div class="profile-import-grid grid gap-6 lg:gap-8">
					<!-- CV column -->
					<div
						class="studio-entry-panel flex flex-col gap-5 p-5 sm:p-6"
						aria-labelledby="import-cv-heading"
						aria-busy={cvBusy}
					>
						{#if cvBusy}
							<BusyBar label={busyAction === 'file' ? t.readingFile : t.structuring} />
							{#if importSlow}
								<button
									type="button"
									class="btn-outline action-cancel self-start"
									onclick={cancelImport}><ActionIcon kind="cancel" />{copy.cancel}</button
								>
							{/if}
						{/if}
						<div class="space-y-1 border-b border-rule/60 pb-4">
							<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
								{t.sourceA}
							</p>
							<h2 id="import-cv-heading" class="font-display text-xl font-semibold text-ink">
								{t.cvHeading}
							</h2>
							<p class="text-sm text-ink-muted leading-relaxed">{t.cvLead}</p>
						</div>

						<div class="space-y-3">
							<h3 class="text-sm font-semibold text-ink">{t.uploadCv}</h3>
							<p class="text-sm text-ink-muted">{t.uploadCvHint}</p>
							<div class="flex flex-wrap items-center gap-3">
								<label class="file-btn action-upload relative">
									<ActionIcon kind="upload" />
									{busyAction === 'file' ? t.readingFile : t.chooseFile}
									<input
										bind:this={fileInput}
										type="file"
										accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
										onchange={(event) => onFileChange(event, 'cv')}
										disabled={busy}
									/>
								</label>
								{#if fileName}
									<span class="text-sm text-ink-muted">{fileName}</span>
								{/if}
							</div>
							{#if error && errorOn === 'file'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.pasteCv}</h3>
							<CvPasteEditor
								label={t.fullCv}
								placeholder={t.cvPlaceholder}
								lang={studioLang.current}
								disabled={busy}
								bind:text={pasteCvText}
								bind:html={pasteCvHtml}
							/>
							<button
								type="button"
								class="btn-outline action-add self-start"
								bind:this={cvPasteButton}
								disabled={busy || pasteCvText.trim().length < 40}
								onclick={() => ingestPaste('cv')}
							>
								<ActionIcon kind="add" />{busyAction === 'paste-cv' ? t.structuring : t.addCvPaste}
							</button>
							{#if error && errorOn === 'paste-cv'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>
					</div>

					<!-- LinkedIn column -->
					<div
						class="studio-entry-panel flex flex-col gap-5 p-5 sm:p-6"
						aria-labelledby="import-li-heading"
						aria-busy={liBusy}
					>
						{#if liBusy}
							<BusyBar
								label={busyAction === 'url'
									? t.fetching
									: busyAction === 'file-li'
										? t.readingFile
										: t.structuring}
							/>
							{#if importSlow}
								<button
									type="button"
									class="btn-outline action-cancel self-start"
									onclick={cancelImport}><ActionIcon kind="cancel" />{copy.cancel}</button
								>
							{/if}
						{/if}
						<div class="space-y-1 border-b border-rule/60 pb-4">
							<p class="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
								{t.sourceB}
							</p>
							<h2 id="import-li-heading" class="font-display text-xl font-semibold text-ink">
								{t.liHeading}
							</h2>
							<p class="text-sm text-ink-muted leading-relaxed">{t.liLead}</p>
						</div>

						<div class="space-y-3">
							<h3 class="text-sm font-semibold text-ink">{t.profileUrl}</h3>
							<p class="text-sm text-ink-muted">{t.urlHint}</p>
							<label class="block space-y-1.5">
								<span class="text-sm text-ink-muted">{t.url}</span>
								<input
									class="field-input"
									type="url"
									placeholder={t.urlPlaceholder}
									bind:value={url}
									disabled={busy}
								/>
							</label>
							<button
								type="button"
								class="btn-primary action-add self-start"
								bind:this={urlButton}
								disabled={busy || !url.trim()}
								onclick={() => ingestUrl()}
							>
								<ActionIcon kind="add" />{busyAction === 'url' ? t.fetching : t.addFromUrl}
							</button>
							{#if error && errorOn === 'url'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.uploadLi}</h3>
							<p class="text-sm text-ink-muted">{t.uploadLiHint}</p>
							<div class="flex flex-wrap items-center gap-3">
								<label class="file-btn file-btn-outline action-upload">
									<ActionIcon kind="upload" />
									{busyAction === 'file-li' ? t.readingFile : t.chooseLi}
									<input
										bind:this={liFileInput}
										type="file"
										accept=".pdf,application/pdf"
										onchange={(event) => onFileChange(event, 'linkedin')}
										disabled={busy}
									/>
								</label>
								{#if liFileName}
									<span class="text-sm text-ink-muted">{liFileName}</span>
								{/if}
							</div>
							{#if error && errorOn === 'file-li'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>

						<div class="space-y-3 border-t border-rule/50 pt-5">
							<h3 class="text-sm font-semibold text-ink">{t.pasteLi}</h3>
							<label class="block space-y-1.5">
								<span class="text-sm text-ink-muted">{t.about}</span>
								<textarea
									class="field-input min-h-32 py-3"
									bind:value={pasteLiText}
									placeholder={t.liPlaceholder}
									disabled={busy}></textarea>
							</label>
							<button
								type="button"
								class="btn-outline action-add self-start"
								bind:this={liPasteButton}
								disabled={busy || pasteLiText.trim().length < 40}
								onclick={() => ingestPaste('linkedin')}
							>
								<ActionIcon kind="add" />{busyAction === 'paste-li' ? t.structuring : t.addLiPaste}
							</button>
							{#if error && errorOn === 'paste-li'}
								<p
									id="import-action-error"
									tabindex="-1"
									class="status-note"
									data-tone="fail"
									role="alert"
								>
									<span class="status-note__label">{t.importIssue}</span>
									{error}
								</p>
							{/if}
						</div>
					</div>
				</div>

				<div class="flex flex-wrap items-center justify-between gap-3 border-t border-rule/50 pt-4">
					<div class="space-y-1">
						<p class="text-sm text-ink-muted">{t.demo}</p>
						<button type="button" class="btn-outline" disabled={busy} onclick={loadSampleProfile}>
							{t.loadSample}
						</button>
					</div>
					{#if !profile}
						<a href={resolve('/app')} class="btn-outline self-start no-underline"
							>{copy.backToStudio}</a
						>
					{/if}
				</div>
			</section>
		{/if}

		{#if panel === 'date-review' && pendingDateReview}
			<section
				class="studio-entry-panel space-y-4 p-5 sm:p-6"
				aria-labelledby="linkedin-date-review-heading"
			>
				<h2
					id="linkedin-date-review-heading"
					class="font-display text-xl font-semibold"
					tabindex="-1"
					bind:this={dateReviewHeading}
				>
					{t.dateReview.title}
				</h2>
				<p class="text-sm text-ink-muted">{t.dateReview.description}</p>
				<p class="text-sm break-words text-ink">
					{pendingDateReview.conflicts[0]?.incoming.source.label}
				</p>
				<form class="space-y-4" onsubmit={applyDateReview}>
					{#each pendingDateReview.conflicts as conflict, index (index)}
						{@const role = profile?.experience.find((row) => row.id === conflict.current.roleId)}
						<fieldset class="min-w-0 space-y-2 rounded-xl border border-rule/70 p-3">
							<legend class="max-w-full break-words px-1 text-sm font-semibold">
								{role?.title} · {role?.company} · {t.dateReview[conflict.field]}
							</legend>
							<label class="flex cursor-pointer items-start gap-2 rounded-lg p-2 text-sm">
								<input
									type="radio"
									class="mt-0.5"
									name={`linkedin-date-${index}`}
									required
									checked={dateChoices[index] === 'current'}
									onchange={() => (dateChoices[index] = 'current')}
								/>
								<span>{t.dateReview.keep}: <strong>{conflict.current.value}</strong></span>
							</label>
							<label class="flex cursor-pointer items-start gap-2 rounded-lg p-2 text-sm">
								<input
									type="radio"
									class="mt-0.5"
									name={`linkedin-date-${index}`}
									required
									checked={dateChoices[index] === 'linkedin'}
									onchange={() => (dateChoices[index] = 'linkedin')}
								/>
								<span>{t.dateReview.use}: <strong>{conflict.incoming.value}</strong></span>
							</label>
						</fieldset>
					{/each}
					{#if staleDateReview}
						<p class="status-note" data-tone="caution" role="alert">{t.dateReview.stale}</p>
					{/if}
					<div class="flex flex-wrap gap-3">
						<button type="submit" class="btn-primary" disabled={!allDatesChosen || staleDateReview}>
							{t.dateReview.apply}
						</button>
						<button type="button" class="btn-outline" onclick={discardDateReview}>
							{t.dateReview.discard}
						</button>
					</div>
				</form>
			</section>
		{/if}

		{#if panel === 'review' && profile}
			{#if profile.needsUserInput.length}
				<div class="status-note" data-tone="caution" role="status">
					<span class="status-note__label">{t.needsReview}</span>
					{profile.needsUserInput.join(', ')}
				</div>
			{/if}
			{#if profile.rawSources.length}
				<p class="text-sm text-ink-muted">
					{t.sourcesMerged}: {profile.rawSources.map((s) => `${s.kind} (${s.label})`).join(' · ')}
				</p>
			{/if}

			<p
				class="review-order-note text-sm text-ink-muted"
				data-review-order={reviewOrder.followsCv ? 'source' : 'default'}
			>
				{#if reviewOrder.followsCv}
					<span>{pt ? 'Ordem identificada no CV:' : 'Detected CV order:'}</span>
					<strong>{reviewOrder.sourceLabel}</strong>
					<span>{pt ? 'As demais seções aparecem no final.' : 'Other sections follow below.'}</span>
				{:else}
					{pt ? 'Ordem padrão do perfil' : 'Default profile order'}
				{/if}
			</p>

			<div class="review-workspace">
				<nav class="review-index" aria-labelledby="profile-review-index-label">
					<h2 id="profile-review-index-label" class="font-display text-lg font-semibold">
						{pt ? 'Seções do perfil' : 'Profile sections'}
					</h2>
					<ol>
						{#each reviewOrder.sections as section, index (section)}
							<li>
								<a
									href={`#profile-review-${section}`}
									aria-current={(activeSection ?? reviewOrder.sections[0]) === section
										? 'location'
										: undefined}
									onclick={(event) => jumpToSection(event, section)}
								>
									<span aria-hidden="true" class="review-index-number"
										>{String(index + 1).padStart(2, '0')}</span
									>
									<span>{sectionNames[section]}</span>
								</a>
							</li>
						{/each}
					</ol>
				</nav>
				<div class="review-editors">
					{#each reviewOrder.sections as section (section)}
						{@const headingId = `profile-review-${section}-heading`}
						<section
							id={`profile-review-${section}`}
							class="studio-entry-panel review-editor space-y-4 p-5 sm:p-6"
							aria-labelledby={headingId}
							tabindex="-1"
							onfocusin={() => (activeSection = section)}
						>
							{#if section === 'identity'}
								<h2 id={headingId} class="font-display text-xl font-semibold">
									{sectionNames[section]}
								</h2>
								<div class="grid gap-4 sm:grid-cols-2">
									<label class="block space-y-1.5 sm:col-span-2">
										<span class="text-sm font-medium text-ink">{t.fullName}</span>
										<input class="field-input" bind:value={profile.identity.fullName} />
									</label>
									<label class="block space-y-1.5">
										<span class="text-sm font-medium text-ink">{t.email}</span>
										<input class="field-input" bind:value={profile.identity.email} />
									</label>
									<ProfilePhoneField
										label={t.phone}
										lang={studioLang.current}
										bind:value={profile.identity.phone}
									/>
									<label class="block space-y-1.5 sm:col-span-2">
										<span class="text-sm font-medium text-ink">{t.headline}</span>
										<input class="field-input" bind:value={profile.identity.headline} />
									</label>
									<div class="sm:col-span-2">
										<ProfileLocationField
											label={t.location}
											lang={studioLang.current}
											bind:value={profile.identity.location}
										/>
									</div>
								</div>
							{:else if section === 'summary'}
								<h2 id={headingId} class="font-display text-xl font-semibold">
									{sectionNames[section]}
								</h2>
								<label class="block space-y-1.5">
									<span class="sr-only">{t.summary}</span>
									<textarea class="field-input min-h-28 py-3" bind:value={profile.summary}
									></textarea>
								</label>
							{:else if section === 'experience'}
								<h2 id={headingId} class="font-display text-xl font-semibold">
									{t.experience(profile.experience.length)}
								</h2>
								{#each profile.experience as job (job.id)}
									<article
										class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0"
									>
										<label class="block space-y-1.5">
											<span class="text-sm font-medium text-ink">{t.titleField}</span>
											<input class="field-input" bind:value={job.title} />
										</label>
										<label class="block space-y-1.5">
											<span class="text-sm font-medium text-ink">{t.company}</span>
											<input class="field-input" bind:value={job.company} />
										</label>
										<div class="grid grid-cols-2 gap-3">
											<DatePicker
												label={t.start}
												lang={studioLang.current}
												bind:value={job.start}
											/>
											<DatePicker
												label={t.end}
												lang={studioLang.current}
												bind:value={job.end}
												allowCurrent
											/>
										</div>
										<ProfileLocationField
											label={t.location}
											lang={studioLang.current}
											bind:value={job.location}
										/>
										<ExperienceBullets
											bullets={job.bullets}
											lang={studioLang.current}
											onchange={(next) => {
												job.bullets = next;
											}}
										/>
									</article>
								{:else}
									<p class="text-sm text-ink-muted">
										{t.noExperience}
									</p>
								{/each}
							{:else if section === 'education'}
								<div class="flex flex-wrap items-center justify-between gap-2">
									<h2 id={headingId} class="font-display text-xl font-semibold">
										{t.education(profile.education.length)}
									</h2>
									<button
										type="button"
										class="btn-outline action-add text-xs"
										onclick={addEducation}><ActionIcon kind="add" />{t.add}</button
									>
								</div>
								{#each profile.education as ed (ed.id)}
									<article
										class="space-y-3 border-t border-rule/60 pt-4 first:border-t-0 first:pt-0"
									>
										<label class="block space-y-1.5">
											<span class="text-sm font-medium text-ink">{t.degree}</span>
											<input class="field-input" bind:value={ed.degree} />
										</label>
										<label class="block space-y-1.5">
											<span class="text-sm font-medium text-ink">{t.school}</span>
											<input class="field-input" bind:value={ed.school} />
										</label>
										<div class="grid grid-cols-2 gap-3">
											<DatePicker label={t.start} lang={studioLang.current} bind:value={ed.start} />
											<DatePicker label={t.end} lang={studioLang.current} bind:value={ed.end} />
										</div>
										<button
											type="button"
											class="btn-outline action-danger text-sm"
											onclick={() => removeEducation(ed.id)}
										>
											<ActionIcon kind="remove" />{t.remove}
										</button>
									</article>
								{:else}
									<p class="text-sm text-ink-muted">{t.noEducation}</p>
								{/each}
							{:else if section === 'certifications'}
								<CertificationEditor
									{headingId}
									certifications={profile.certifications ?? []}
									lang={studioLang.current}
									onchange={(next) => {
										if (profile) profile.certifications = next;
									}}
								/>
							{:else}
								<h2 id={headingId} class="font-display text-xl font-semibold">
									{sectionNames[section]}
								</h2>
								<ProfileEntryEditor
									kind={section}
									entries={profile[section]}
									details={profile.entryDetails?.[section]}
									lang={studioLang.current}
									hideLegend
									onchange={(entries, notes) => updateEntries(section, entries, notes)}
									oninvalid={section === 'links' ? (invalid) => (invalidLink = invalid) : undefined}
								/>
							{/if}
						</section>
					{/each}
				</div>
			</div>

			<div class="flex flex-wrap gap-3 border-t border-rule/70 pt-6">
				<button type="button" class="btn-primary" disabled={invalidLink} onclick={persistEdits}>
					{returnTo === '/app/applications/new' ? t.saveAndContinue : t.save}
				</button>
				{#if returnTo === '/app/applications/new' && !invalidLink}
					<a
						href={resolve('/app/applications/new')}
						class="btn-secondary no-underline"
						onclick={() => persistProfile(profile!)}>{t.continueToJob}</a
					>
				{/if}
				<button type="button" class="btn-outline" onclick={() => (panel = 'import')}
					>{t.importMore}</button
				>
				<button type="button" class="btn-outline action-danger" onclick={resetProfile}
					><ActionIcon kind="discard" />{t.clear}</button
				>
				<a href={resolve('/app')} class="btn-outline no-underline">{copy.backToStudio}</a>
			</div>
		{/if}
	</div>
</div>

<style>
	.review-workspace {
		display: grid;
		gap: clamp(1rem, 3vw, 2rem);
	}
	.review-order-note {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 0.5rem;
		overflow-wrap: anywhere;
	}
	.review-editors {
		display: grid;
		gap: clamp(1rem, 3vw, 1.75rem);
		min-width: 0;
	}
	.review-editor {
		scroll-margin-block-start: 9rem;
	}
	.review-editor:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.review-index {
		min-width: 0;
	}
	.review-index ol {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		padding: 0;
		margin: 0.5rem 0 0;
		list-style: none;
	}
	.review-index a {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		border: 1px solid transparent;
		border-radius: var(--md-sys-shape-corner-medium);
		padding: 0.45rem 0.6rem;
		color: var(--ink);
		font-size: 0.875rem;
		text-decoration: none;
	}
	.review-index a:hover {
		background: var(--canvas-muted);
	}
	.review-index a[aria-current='location'] {
		border-color: var(--accent);
		background: var(--accent-soft);
		font-weight: 600;
	}
	.review-index-number {
		color: var(--ink-muted);
		font-variant-numeric: tabular-nums;
	}
	@media (min-width: 1024px) {
		.review-workspace {
			grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr);
			align-items: start;
		}
		.review-index {
			position: sticky;
			top: calc(var(--intro-studio-header-height) + 1.25rem);
			max-height: calc(100dvh - var(--intro-studio-header-height) - 2.5rem);
			overflow-y: auto;
			padding-inline-end: 0.75rem;
		}
		.review-index ol {
			display: grid;
		}
		.review-editor {
			scroll-margin-block-start: calc(var(--intro-studio-header-height) + 1.25rem);
		}
	}

	@media (min-width: 1024px) {
		.profile-import-grid {
			grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
		}
	}
</style>
