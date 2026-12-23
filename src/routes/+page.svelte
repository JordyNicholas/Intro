<script lang="ts">
	import { resolve } from '$app/paths';
	import { getContext } from 'svelte';
	import { landingCopy } from '$lib/ux/landing-copy';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import BrandLockup from '$lib/components/brand/BrandLockup.svelte';
	import ThemeToggle from '$lib/components/studio/ThemeToggle.svelte';
	import StudioLangToggle from '$lib/components/studio/StudioLangToggle.svelte';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		connectionLabel,
		hasConfiguredConnection
	} from '$lib/ai/connection-store';
	import { revealWhenVisible } from '$lib/ux/motion';

	const connectionContext = getContext<AiConnectionContext>(AI_CONNECTION_CONTEXT);
	const connection = $derived(connectionContext.current);

	const configured = $derived(hasConfiguredConnection(connection));
	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(landingCopy(studioLang.current));
</script>

<svelte:head>
	<title>{copy.title}</title>
</svelte:head>

<div class="welcome flex min-h-dvh flex-col">
	<header
		class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6"
	>
		<BrandLockup size="sm" />
		<nav aria-label={copy.primary} class="flex flex-wrap items-center gap-3 sm:gap-4">
			<StudioLangToggle />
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
					href={resolve('/app')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline">{copy.open}</a
				>
				<a
					href={resolve('/setup/ai')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline"
				>
					{copy.configure}
				</a>
			{/if}
		</nav>
	</header>

	<section class="welcome-hero mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
		<div class="flex flex-col items-start gap-8 sm:gap-10">
			<div class="motion-fade flex flex-col items-start gap-8 sm:gap-10">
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
					<a href={resolve('/setup/ai')} class="btn-primary no-underline">{copy.configure}</a>
					<a href={resolve('/app')} class="btn-secondary no-underline">{copy.open}</a>
					<a
						href={resolve('/setup/ai?mode=manual')}
						class="text-sm font-medium text-accent underline-offset-4 hover:underline"
						>{copy.manual}</a
					>
					<a href="#how" class="text-sm font-medium text-accent underline-offset-4 hover:underline"
						>{copy.how}</a
					>
				{/if}
			</div>
		</div>
		<figure class="welcome-preview m-0">
			<div class="welcome-sheet">
				<p class="welcome-sample-name">Avery Quinn</p>
				<p class="welcome-sample-role">{copy.sample.role}</p>
				<p class="welcome-sample-section">{copy.sample.experience}</p>
				<p class="welcome-sample-entry">{copy.sample.entry}</p>
				<p>{copy.sample.work}</p>
				<p class="welcome-sample-section">{copy.sample.skills}</p>
				<p>TypeScript · PostgreSQL · REST APIs</p>
			</div>
			<figcaption class="mt-2 text-sm text-ink-muted">{copy.sample.label}</figcaption>
		</figure>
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
					<a href={resolve('/app')} class="btn-primary no-underline">{copy.open}</a>
				{/if}
			</div>
		</div>
	</section>
</div>

<style>
	.welcome {
		--canvas: var(--intro-studio-canvas);
		--surface: var(--intro-studio-surface);
		--ink: var(--intro-studio-ink);
		--ink-muted: var(--intro-studio-muted);
		--rule: var(--intro-studio-rule);
		--accent: var(--intro-studio-action);
		--on-accent: var(--intro-studio-on-action);
		--font-sans: var(--intro-studio-sans);
		--font-display: var(--intro-studio-serif);
		background: var(--canvas);
		color: var(--ink);
		font-family: var(--font-sans);
	}

	.welcome-hero {
		display: grid;
		align-items: center;
		gap: clamp(32px, 7vw, 88px);
	}

	h1 {
		font-size: clamp(2.15rem, 5vw, 4.4rem);
		line-height: 1.13;
		font-weight: 700;
		overflow-wrap: break-word;
	}

	.welcome-preview {
		min-width: 0;
		max-width: 27rem;
		width: 100%;
		padding: clamp(12px, 2.5vw, 24px);
		background: var(--surface);
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-large);
	}

	.welcome-sheet {
		min-height: 18rem;
		padding: clamp(16px, 3vw, 32px);
		background: var(--intro-fit-preview-paper);
		color: var(--intro-fit-preview-ink);
		border: 1px solid var(--rule);
		font:
			1rem/1.4 Georgia,
			serif;
	}

	.welcome-sheet p {
		margin: 0;
	}

	.welcome-sheet .welcome-sample-name {
		font-size: 1.45rem;
		font-weight: 700;
	}

	.welcome-sheet .welcome-sample-role {
		color: var(--intro-fit-preview-muted);
	}

	.welcome-sheet .welcome-sample-section {
		margin: 1rem 0 0.3rem;
		border-bottom: 1px solid var(--intro-fit-preview-muted);
		font-weight: 700;
	}

	.welcome-sample-entry {
		font-weight: 700;
	}

	@media (min-width: 768px) {
		.welcome-hero {
			min-height: min(39rem, calc(100dvh - 7rem));
			grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
		}
	}
</style>
