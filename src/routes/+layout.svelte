<script lang="ts">
	import '@fontsource-variable/roboto-flex';
	import '$lib/theme/m3-tokens.generated.css';
	import 'virtual:uno.css';
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { browser } from '$app/environment';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import StudioNav from '$lib/components/studio/StudioNav.svelte';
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
		connectionLabel,
		connectionMissingApiKey,
		hasConfiguredConnection,
		loadConnection,
		studioHomeHref
	} from '$lib/ai/connection-store';
	import { warmSecretVault } from '$lib/ai/secret-vault';
	import { hydrateFromMirrorIfEmpty } from '$lib/db/mirror-client';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import { shouldFadeRoute } from '$lib/ux/motion';
	import { enableM3Ripples } from '$lib/ux/m3-ripple';

	let { children } = $props();

	let lang = $state<ApplicationLang>('en');
	const studioLangContext: StudioLangContext = {
		get current() {
			return lang;
		},
		set current(value) {
			lang = value;
			saveStudioLang(value);
			if (browser) document.documentElement.lang = value === 'pt' ? 'pt-BR' : 'en';
		}
	};
	setContext(STUDIO_LANG_CONTEXT, studioLangContext);
	const copy = $derived(studioCopy(lang));

	let connection = $state<AiConnection | null>(null);

	$effect(() => {
		void page.url.pathname;
		connection = loadConnection();
	});

	onMount(() => {
		studioLangContext.current = loadStudioLang();
		const stopRipples = enableM3Ripples();
		void (async () => {
			await warmSecretVault();
			await hydrateFromMirrorIfEmpty();
			connection = loadConnection();
		})();
		return () => stopRipples();
	});

	const isMarketing = $derived(page.url.pathname === '/');
	const isHarness = $derived(page.url.pathname.startsWith('/dev/'));
	const showStudioChrome = $derived(
		page.url.pathname.startsWith('/app') || page.url.pathname.startsWith('/setup')
	);

	let previousPath: string | null = null;
	let fadeRoute = $state(false);

	$effect.pre(() => {
		const path = page.url.pathname;
		fadeRoute = shouldFadeRoute(previousPath, path);
		previousPath = path;
	});

	const brandHref = $derived(studioHomeHref(connection));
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

<svelte:body class:atmosphere={isMarketing} />

<NoticeRegion />

<div
	class="flex min-h-dvh flex-col {isMarketing ? 'bg-transparent' : 'bg-canvas'}"
	class:paper-grain={isMarketing}
>
	{#if !isMarketing && !isHarness}
		<header class="sticky top-0 z-10 border-b border-rule bg-surface">
			<div
				class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:gap-4 sm:px-6 sm:py-3"
			>
				<a
					href={resolve(brandHref as '/' | '/app')}
					class="inline-flex min-h-11 items-center no-underline"
					aria-label={copy.chrome.studioHome}
				>
					<BrandLockup size="sm" />
				</a>
				<div class="flex min-w-0 items-center gap-2 sm:gap-3">
					{#if showStudioChrome}
						<StudioLangToggle />
					{/if}
					<ThemeToggle />
					{#if connected}
						<a
							href={resolve('/setup/ai')}
							class="inline-flex min-h-11 max-w-[9.5rem] items-center truncate text-sm text-accent underline-offset-4 hover:underline sm:max-w-none"
							title={connectionLabel(connection, lang)}
						>
							<span class="sm:hidden">AI</span>
							<span class="hidden sm:inline"
								>{connectionMissingApiKey(connection)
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
				<!-- Mobile / narrow: horizontal strip under brand -->
				<div class="mx-auto max-w-6xl px-4 sm:px-6 md:hidden">
					<StudioNav orientation="horizontal" />
				</div>
			{/if}
		</header>
	{/if}

	{#if showStudioChrome}
		<div class="relative flex flex-1">
			<aside
				class="studio-rail sticky top-[3.25rem] hidden h-[calc(100dvh-3.25rem)] w-56 shrink-0 bg-surface md:block"
				aria-label={copy.chrome.navAria}
			>
				<StudioNav orientation="vertical" />
			</aside>
			<main class="flex min-w-0 flex-1 flex-col bg-transparent" tabindex="-1">
				{#key page.url.pathname}
					<div class="flex min-w-0 flex-1 flex-col" class:route-fade={fadeRoute}>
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
