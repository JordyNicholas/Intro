<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { loadConnection, connectionLabel } from '$lib/ai/connection-store';
	import { loadProfile, profileSummaryLabel } from '$lib/profile/store';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import type { Profile } from '$lib/domain/profile';

	let connection = $state<AiConnection | null>(null);
	let profile = $state<Profile | null>(null);
	let ready = $state(false);

	$effect(() => {
		if (!browser) return;
		connection = loadConnection();
		profile = loadProfile();
		ready = true;
		if (!connection) {
			goto('/setup/ai');
		}
	});
</script>

<svelte:head>
	<title>Studio — Intro</title>
</svelte:head>

{#if ready && connection}
	<div class="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
		<div class="space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Studio</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight">Your applications</h1>
			<p class="max-w-2xl text-ink-muted leading-relaxed">
				AI: {connectionLabel(connection)}. Profile: {profileSummaryLabel(profile)}.
			</p>
		</div>

		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<a
				href="/app/profile"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">Profile</span>
				<span class="mt-1 block text-sm text-ink-muted">
					Import PDF/DOCX, URL, or paste — then edit the structured draft.
				</span>
			</a>
			<a
				href="/setup/ai"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">AI settings</span>
				<span class="mt-1 block text-sm text-ink-muted">Change provider or switch to manual.</span>
			</a>
			<div class="rounded-md border border-dashed border-rule px-4 py-4">
				<span class="block font-semibold text-ink-muted">New application</span>
				<span class="mt-1 block text-sm text-ink-muted">Next: template → job → generate.</span>
			</div>
		</div>
	</div>
{/if}
