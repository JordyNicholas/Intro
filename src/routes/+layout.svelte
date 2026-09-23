<script lang="ts">
	import '@fontsource-variable/newsreader';
	import 'virtual:uno.css';
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import StudioNav from '$lib/components/studio/StudioNav.svelte';
	import {
		connectionLabel,
		loadConnection,
		studioHomeHref
	} from '$lib/ai/connection-store';
	import type { AiConnection } from '$lib/domain/ai-connection';

	let { children } = $props();

	let connection = $state<AiConnection | null>(null);

	$effect(() => {
		void page.url.pathname;
		connection = loadConnection();
	});

	const isMarketing = $derived(page.url.pathname === '/');
	const showStudioChrome = $derived(
		page.url.pathname.startsWith('/app') || page.url.pathname.startsWith('/setup')
	);
	const brandHref = $derived(studioHomeHref(connection));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Intro</title>
	<meta
		name="description"
		content="Turn one profile into role-fit introductions — CV and cover letter, on your terms."
	/>
</svelte:head>

<div class="paper-grain min-h-dvh flex flex-col">
	{#if !isMarketing}
		<header class="border-b border-rule/70 bg-surface/80 backdrop-blur z-10">
			<div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
				<a href={brandHref} class="no-underline" aria-label="Intro studio home">
					<BrandLockup size="sm" />
				</a>
				<p class="truncate text-sm text-ink-muted" title={connectionLabel(connection)}>
					{connectionLabel(connection)}
				</p>
			</div>
			{#if showStudioChrome}
				<div class="mx-auto max-w-5xl px-4 sm:px-6">
					<StudioNav />
				</div>
			{/if}
		</header>
	{/if}

	<main class="flex flex-1 flex-col">
		{@render children()}
	</main>
</div>
