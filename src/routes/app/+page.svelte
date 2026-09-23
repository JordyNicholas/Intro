<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { loadConnection, connectionLabel } from '$lib/ai/connection-store';
	import { loadProfile, profileSummaryLabel } from '$lib/profile/store';
	import { listApplications } from '$lib/job/store';
	import { loadWizardDraft } from '$lib/job/wizard-draft';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import type { Profile } from '$lib/domain/profile';
	import type { Application } from '$lib/domain/application';

	let connection = $state<AiConnection | null>(null);
	let profile = $state<Profile | null>(null);
	let applications = $state<Application[]>([]);
	let hasDraft = $state(false);
	let ready = $state(false);

	$effect(() => {
		if (!browser) return;
		// Read into locals first — assigning then reading `$state` in the same effect loops.
		const nextConnection = loadConnection();
		const nextProfile = loadProfile();
		const nextApplications = listApplications();
		const nextDraft = Boolean(loadWizardDraft());
		connection = nextConnection;
		profile = nextProfile;
		applications = nextApplications;
		hasDraft = nextDraft;
		ready = true;
		if (!nextConnection) {
			goto(resolve('/setup/ai'));
		}
	});
</script>

<svelte:head>
	<title>Studio — Intro</title>
</svelte:head>

{#if ready && connection}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-10 sm:px-6">
		<div class="space-y-3">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Studio</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
				Your applications
			</h1>
			<p class="max-w-xl text-ink-muted leading-relaxed">
				AI: {connectionLabel(connection)}. Profile: {profileSummaryLabel(profile)}.
			</p>
			<div class="flex flex-wrap gap-3 pt-1">
				<a href={resolve('/app/applications/new')} class="btn-primary no-underline">
					{hasDraft ? 'Continue draft' : 'New application'}
				</a>
				{#if hasDraft}
					<a href={resolve('/app/applications/new')} class="btn-secondary no-underline"
						>Resume unfinished target</a
					>
				{/if}
			</div>
		</div>

		<section class="space-y-4 border-t border-rule/70 pt-8">
			<h2 class="font-display text-xl font-semibold">Recent</h2>
			{#if !applications.length}
				<p class="text-sm text-ink-muted">
					No applications yet. Start with a job URL or paste — then choose CV, letter, or both.
				</p>
			{:else}
				<ul class="divide-y divide-rule/70 border-y border-rule/70">
					{#each applications as item (item.id)}
						<li>
							<a
								href={resolve(`/app/applications/${item.id}`)}
								class="flex flex-col gap-1 py-4 no-underline transition-colors hover:text-accent sm:flex-row sm:items-baseline sm:justify-between"
							>
								<span class="font-medium text-ink">{item.label}</span>
								<span class="text-sm text-ink-muted">
									{item.outputs.join(', ')} · {item.status} · {item.companyFacts.filter(
										(f) => f.status === 'approved'
									).length} approved facts
								</span>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
{/if}
