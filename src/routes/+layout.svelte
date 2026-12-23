<script lang="ts">
	import '@fontsource-variable/roboto-flex';
	import '$lib/theme/m3-tokens.generated.css';
	import 'virtual:uno.css';
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { browser } from '$app/environment';
	import { onMount, tick } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import StudioWorkspaceNav from '$lib/components/studio/StudioWorkspaceNav.svelte';
	import StudioLangToggle from '$lib/components/studio/StudioLangToggle.svelte';
	import ThemeToggle from '$lib/components/studio/ThemeToggle.svelte';
	import NoticeRegion from '$lib/components/NoticeRegion.svelte';
	import { setContext } from 'svelte';
	import {
		loadStudioLang,
		saveStudioLang,
		STUDIO_LANG_CONTEXT,
		type StudioLangContext
	} from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import type { ApplicationLang } from '$lib/domain/application';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		connectionLabel,
		connectionMissingApiKey,
		hasConfiguredConnection,
		loadConnection,
		studioHomeHref
	} from '$lib/ai/connection-store';
	import { warmSecretVault } from '$lib/ai/secret-vault';
	import { hydrateFromMirrorIfEmpty } from '$lib/db/mirror-client';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import { enableM3Ripples } from '$lib/ux/m3-ripple';
	import { applyNavTransition } from '$lib/ux/view-transition';
	import { enterWorkspaceSurface } from '$lib/ux/workspace-motion';

	let { children } = $props();

	let lang = $state<ApplicationLang>('en');
	let workspace: HTMLElement | undefined = $state();
	let chrome: HTMLElement | undefined = $state();
	let localeAnimations: (Animation | undefined)[] = [];
	let localeRequest = 0;
	let routeAnimation: Animation | undefined;

	function applyLanguage(value: ApplicationLang) {
		lang = value;
		saveStudioLang(value);
		if (browser) document.documentElement.lang = value === 'pt' ? 'pt-BR' : 'en';
	}
	const studioLangContext: StudioLangContext = {
		get current() {
			return lang;
		},
		set current(value) {
			if (value === lang) return;
			const request = ++localeRequest;
			applyLanguage(value);
			void tick().then(() => {
				if (request !== localeRequest) return;
				for (const animation of localeAnimations) animation?.cancel();
				localeAnimations = [workspace, chrome].map((surface) =>
					surface ? enterWorkspaceSurface(surface, value === 'pt' ? 1 : -1) : undefined
				);
			});
		}
	};
	setContext(STUDIO_LANG_CONTEXT, studioLangContext);
	const copy = $derived(studioCopy(lang));

	let connection = $state<AiConnection | null>(null);
	const connectionContext: AiConnectionContext = {
		get current() {
			return connection;
		}
	};
	setContext(AI_CONNECTION_CONTEXT, connectionContext);

	$effect(() => {
		void page.url.pathname;
		connection = loadConnection();
	});

	onMount(() => {
		applyLanguage(loadStudioLang());
		const stopRipples = enableM3Ripples();
		// A slow or unavailable native keychain must not hold up the
		// independent local profile/application mirror.
		void warmSecretVault().then(() => {
			connection = loadConnection();
		});
		void hydrateFromMirrorIfEmpty().then(() => {
			connection = loadConnection();
		});
		return () => stopRipples();
	});

	const isMarketing = $derived(page.url.pathname === '/');
	const isHarness = $derived(page.url.pathname.startsWith('/dev/'));
	const showStudioChrome = $derived(
		page.url.pathname.startsWith('/app') || page.url.pathname.startsWith('/setup')
	);

	onNavigate((navigation) =>
		applyNavTransition(navigation, document, (direction) => {
			routeAnimation?.cancel();
			if (workspace)
				routeAnimation = enterWorkspaceSurface(workspace, direction === 'back' ? -1 : 1);
		})
	);

	const brandHref = $derived(studioHomeHref(connection, showStudioChrome));
	const connected = $derived(hasConfiguredConnection(connection));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Intro</title>
	<meta
		name="description"
		content="Turn one profile into role-fit introductions — CV and cover letter, on your terms."
	/>
</svelte:head>

<svelte:body class:atmosphere={isMarketing} class:studio-themed={showStudioChrome} />

<NoticeRegion />

<div
	class="flex min-h-dvh flex-col {isMarketing ? 'bg-transparent' : 'bg-canvas'}"
	class:paper-grain={isMarketing}
	class:ink-signal={showStudioChrome}
>
	{#if !isMarketing && !isHarness}
		<header class="studio-header sticky top-0 z-10 border-b border-rule bg-surface">
			<div
				class="studio-header-row flex items-center justify-between gap-3 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3"
			>
				<a
					href={resolve(brandHref as '/' | '/app')}
					class="inline-flex min-h-11 items-center no-underline"
					aria-label={copy.chrome.studioHome}
				>
					<BrandLockup size="sm" />
				</a>
				<div bind:this={chrome} class="flex min-w-0 items-center gap-1 sm:gap-2">
					{#if showStudioChrome}
						<StudioLangToggle chrome />
					{/if}
					<ThemeToggle />
					{#if page.url.pathname.startsWith('/app') || connected}
						<a
							href={resolve('/setup/ai')}
							class="studio-header-control studio-ai-control"
							title={connectionLabel(connection, lang)}
						>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
								aria-hidden="true"
								><path d="M8 3v5m8-5v5M6 8h12v3a6 6 0 0 1-6 6v4m0-4a6 6 0 0 1-6-6V8Z" /></svg
							>
							<span class="sm:hidden">AI</span>
							<span class="hidden sm:inline"
								>{!connected
									? copy.chrome.configureConnection
									: connectionMissingApiKey(connection)
										? copy.chrome.reenterKey
										: copy.chrome.changeConnection}</span
							>
						</a>
					{:else}
						<p class="truncate text-sm text-ink-muted" title={connectionLabel(connection, lang)}>
							{connectionLabel(connection, lang)}
						</p>
					{/if}
				</div>
			</div>
			{#if showStudioChrome}
				<!-- Narrow windows use one themed Browse drawer. -->
				<div class="mx-auto max-w-6xl px-4 sm:px-6 md:hidden">
					<StudioWorkspaceNav orientation="horizontal" />
				</div>
			{/if}
		</header>
	{/if}

	{#if showStudioChrome}
		<div class="relative flex flex-1">
			<aside class="studio-rail sticky hidden shrink-0 md:block" aria-label={copy.chrome.navAria}>
				<StudioWorkspaceNav orientation="vertical" />
			</aside>
			<main
				bind:this={workspace}
				class="studio-workspace flex min-w-0 flex-1 flex-col bg-transparent"
				tabindex="-1"
			>
				{#key page.url.pathname}
					<div class="flex min-w-0 flex-1 flex-col">
						{@render children()}
					</div>
				{/key}
			</main>
		</div>
	{:else}
		<main class="flex flex-1 flex-col bg-transparent" tabindex="-1">
			{@render children()}
		</main>
	{/if}
</div>
