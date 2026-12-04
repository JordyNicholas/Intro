<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import { getContext } from 'svelte';
	import { landingCopy } from '$lib/ux/landing-copy';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import ThemeToggle from '$lib/components/studio/ThemeToggle.svelte';
	import {
		connectionLabel,
		hasConfiguredConnection,
		loadConnection
	} from '$lib/ai/connection-store';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import { revealWhenVisible } from '$lib/ux/motion';

	let connection = $state<AiConnection | null>(null);

	$effect(() => {
		if (!browser) return;
		connection = loadConnection();
	});

	const configured = $derived(hasConfiguredConnection(connection));
	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(landingCopy(studioLang.current));
</script>

<svelte:head>
	<title>{copy.title}</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header class="mx-auto flex w-full max-w-5xl items-center justify-end px-4 py-5 sm:px-6">
		<nav aria-label={copy.primary} class="flex flex-wrap items-center gap-3 sm:gap-4">
			<ThemeToggle />
			{#if configured}
				<a
					href={resolve('/app')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline"
				>
					{copy.open}
				</a>
				<a
					href={resolve('/setup/ai')}
					class="text-sm text-ink-muted underline-offset-4 hover:underline"
				>
					{copy.settings}
				</a>
			{:else}
				<a
					href={resolve('/setup/ai')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline"
				>
					{copy.configure}
				</a>
			{/if}
		</nav>
	</header>

	<section
		class="mx-auto flex w-full max-w-5xl min-h-[calc(100dvh-4.5rem)] flex-col justify-center px-4 pb-20 pt-6 sm:px-6 sm:pb-24"
	>
		<div class="flex flex-col items-start gap-8 sm:gap-10">
			<div class="motion-fade flex flex-col items-start gap-8 sm:gap-10">
				<BrandLockup size="hero" />

				<div class="max-w-2xl space-y-4">
					<h1 class="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
						{copy.headline}
					</h1>
					<p class="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
						{copy.lead}
					</p>
					{#if configured}
						<p class="text-sm text-ink-muted" role="status">
							{connectionLabel(connection)} — {copy.saved}
						</p>
					{/if}
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				{#if configured}
					<a href={resolve('/app')} class="btn-primary no-underline">{copy.open}</a>
					<a href={resolve('/setup/ai')} class="btn-secondary no-underline">{copy.change}</a>
				{:else}
					<a href={resolve('/setup/ai?mode=manual')} class="btn-primary no-underline"
						>{copy.manual}</a
					>
					<a href={resolve('/setup/ai')} class="btn-secondary no-underline">{copy.configure}</a>
					<a href="#how" class="text-sm font-medium text-accent underline-offset-4 hover:underline"
						>{copy.how}</a
					>
				{/if}
			</div>
		</div>
	</section>

	<section id="how" class="motion-reveal border-t border-rule/70" use:revealWhenVisible>
		<div class="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-14 sm:px-6 sm:py-16">
			<div class="max-w-2xl space-y-3">
				<h2 class="font-display text-2xl font-semibold tracking-tight text-accent sm:text-3xl">
					{copy.howTitle}
				</h2>
				<p class="text-base leading-relaxed text-ink-muted sm:text-lg">
					{copy.howLead}
				</p>
			</div>

			<ol class="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
				{#each copy.steps as step, i (step.title)}
					<li class="flex flex-col gap-2">
						<span class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
							{String(i + 1).padStart(2, '0')}
						</span>
						<h3 class="text-lg font-semibold tracking-tight text-ink">{step.title}</h3>
						<p class="text-sm leading-relaxed text-ink-muted">{step.body}</p>
					</li>
				{/each}
			</ol>

			<div>
				{#if configured}
					<a href={resolve('/app')} class="btn-primary no-underline">{copy.open}</a>
				{:else}
					<a href={resolve('/setup/ai?mode=manual')} class="btn-primary no-underline"
						>{copy.manual}</a
					>
				{/if}
			</div>
		</div>
	</section>
</div>
