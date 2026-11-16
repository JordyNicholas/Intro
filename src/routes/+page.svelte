<script lang="ts">
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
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
</script>

<svelte:head>
	<title>Intro — role-fit introductions</title>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header class="mx-auto flex w-full max-w-5xl items-center justify-end px-4 py-5 sm:px-6">
		<nav aria-label="Primary" class="flex flex-wrap items-center gap-3 sm:gap-4">
			<ThemeToggle />
			{#if configured}
				<a
					href={resolve('/app')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline"
				>
					Open studio
				</a>
				<a
					href={resolve('/setup/ai')}
					class="text-sm text-ink-muted underline-offset-4 hover:underline"
				>
					AI settings
				</a>
			{:else}
				<a
					href={resolve('/setup/ai')}
					class="text-sm font-medium text-accent underline-offset-4 hover:underline"
				>
					Configure AI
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
						Turn one profile into role-fit introductions.
					</h1>
					<p class="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
						CV and cover letter, tailored to the job — on your terms. You bring the AI; Intro keeps
						the facts yours.
					</p>
					{#if configured}
						<p class="text-sm text-ink-muted" role="status">
							{connectionLabel(connection)} — your connection is saved in this browser.
						</p>
					{/if}
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				{#if configured}
					<a href={resolve('/app')} class="btn-primary no-underline">Open studio</a>
					<a href={resolve('/setup/ai')} class="btn-secondary no-underline">Change AI settings</a>
				{:else}
					<a href={resolve('/setup/ai')} class="btn-primary no-underline">Configure AI</a>
					<a href="#how" class="btn-secondary no-underline">See how it works</a>
				{/if}
			</div>
		</div>
	</section>

	<section id="how" class="motion-reveal border-t border-rule/70" use:revealWhenVisible>
		<div class="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-14 sm:px-6 sm:py-16">
			<div class="max-w-2xl space-y-3">
				<h2 class="font-display text-2xl font-semibold tracking-tight text-accent sm:text-3xl">
					How it works
				</h2>
				<p class="text-base leading-relaxed text-ink-muted sm:text-lg">
					One profile, many applications. Works with your API key, Ollama, or a provider CLI — Intro
					does not sell the model.
				</p>
			</div>

			<ol class="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
				{#each [{ title: 'Import profile', body: 'PDF or DOCX first, then LinkedIn URL or paste — all become a structured profile you can edit.' }, { title: 'Pick a model', body: 'Choose a curated template, start from blank, or upload a model as structure inspiration.' }, { title: 'Target the job', body: 'Paste a job URL (or the description). Approve company facts before they enter the draft.' }, { title: 'Edit & export', body: 'Generate CV, letter, or both. Edit in-app, then download DOCX or PDF.' }] as step, i (step.title)}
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
					<a href={resolve('/app')} class="btn-primary no-underline">Open studio</a>
				{:else}
					<a href={resolve('/setup/ai')} class="btn-primary no-underline">Configure AI</a>
				{/if}
			</div>
		</div>
	</section>
</div>
