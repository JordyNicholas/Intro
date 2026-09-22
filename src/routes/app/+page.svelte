<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { loadConnection, connectionLabel } from '$lib/ai/connection-store';
	import { loadProfile, profileSummaryLabel } from '$lib/profile/store';
	import { listApplications } from '$lib/job/store';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import type { Profile } from '$lib/domain/profile';
	import type { Application } from '$lib/domain/application';

	let connection = $state<AiConnection | null>(null);
	let profile = $state<Profile | null>(null);
	let applications = $state<Application[]>([]);
	let ready = $state(false);

	$effect(() => {
		if (!browser) return;
		connection = loadConnection();
		profile = loadProfile();
		applications = listApplications();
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

		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<a
				href="/app/applications/new"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">New application</span>
				<span class="mt-1 block text-sm text-ink-muted">
					Job URL or paste → company facts → choose CV / letter.
				</span>
			</a>
			<a
				href="/app/profile"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">Profile</span>
				<span class="mt-1 block text-sm text-ink-muted">Import and edit your structured profile.</span>
			</a>
			<a
				href="/app/templates"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">Templates</span>
				<span class="mt-1 block text-sm text-ink-muted">
					Institutional CV models and blank section builder.
				</span>
			</a>
			<a
				href="/setup/ai"
				class="rounded-md border border-rule bg-surface px-4 py-4 no-underline transition-colors hover:border-accent"
			>
				<span class="block font-semibold text-ink">AI settings</span>
				<span class="mt-1 block text-sm text-ink-muted">Change provider or switch to manual.</span>
			</a>
		</div>

		<section class="space-y-3 border-t border-rule/70 pt-8">
			<h2 class="font-display text-xl font-semibold">Recent</h2>
			{#if !applications.length}
				<p class="text-sm text-ink-muted">No applications yet.</p>
			{:else}
				<ul class="divide-y divide-rule/70 border border-rule rounded-md bg-surface">
					{#each applications as item}
						<li>
							<a
								href="/app/applications/{item.id}"
								class="flex flex-col gap-1 px-4 py-3 no-underline hover:bg-canvas-muted/50 sm:flex-row sm:items-center sm:justify-between"
							>
								<span class="font-medium text-ink">{item.label}</span>
								<span class="text-sm text-ink-muted">
									{item.outputs.join(', ')} · {item.status} · {item.companyFacts.filter((f) => f.status === 'approved').length} approved facts
								</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
{/if}
