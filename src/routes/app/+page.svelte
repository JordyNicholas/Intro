<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext } from 'svelte';
	import { loadConnection, connectionLabel } from '$lib/ai/connection-store';
	import { loadProfile } from '$lib/profile/store';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { listApplications } from '$lib/job/store';
	import { loadWizardDraft } from '$lib/job/wizard-draft';
	import type { AiConnection } from '$lib/domain/ai-connection';
	import type { Profile } from '$lib/domain/profile';
	import { joinApplicationMeta, type Application } from '$lib/domain/application';

	let connection = $state<AiConnection | null>(null);
	let profile = $state<Profile | null>(null);
	let applications = $state<Application[]>([]);
	let hasDraft = $state(false);
	let ready = $state(false);

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const t = $derived(copy.home);
	const profileLabel = $derived(
		profile?.identity.fullName?.trim() || (profile ? t.unnamed : t.noProfile)
	);

	const hasUsableProfile = $derived(
		Boolean(profile?.identity?.fullName?.trim() || profile?.experience?.length)
	);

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
	<title>{t.title}</title>
</svelte:head>

{#if !ready}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-10 sm:px-6">
		<div class="space-y-3">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight sm:text-4xl" data-notice-focus>
				{t.heading}
			</h1>
		</div>
		<section class="space-y-4 border-t border-rule/70 pt-8" aria-busy="true">
			<h2 class="font-display text-xl font-semibold">{t.recent}</h2>
			<div class="list-skeleton">
				<span class="list-skeleton__row" aria-hidden="true"></span>
				<span class="list-skeleton__row" aria-hidden="true"></span>
				<span class="list-skeleton__row" aria-hidden="true"></span>
			</div>
		</section>
	</div>
{:else if connection}
	<div class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-10 sm:px-6">
		<div class="space-y-3">
			<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{t.eyebrow}</p>
			<h1 class="font-display text-3xl font-semibold tracking-tight sm:text-4xl" data-notice-focus>
				{t.heading}
			</h1>
			<p class="max-w-xl text-ink-muted leading-relaxed">
				{t.connection(connectionLabel(connection, studioLang.current), profileLabel)}
			</p>
			<div class="flex flex-wrap gap-3 pt-1">
				{#if hasUsableProfile}
					<a href={resolve('/app/applications/new')} class="btn-primary no-underline">
						{hasDraft ? t.continueDraft : t.newApplication}
					</a>
					<a href={resolve('/app/templates')} class="btn-outline no-underline"
						>{t.browseTemplates}</a
					>
				{:else}
					<a href={resolve('/app/profile')} class="btn-primary no-underline">{t.importFirst}</a>
					<a href={resolve('/app/templates')} class="btn-outline no-underline"
						>{t.browseTemplates}</a
					>
				{/if}
			</div>
		</div>

		<section class="space-y-4 border-t border-rule/70 pt-8">
			<h2 class="font-display text-xl font-semibold">{t.recent}</h2>
			<div class="content-fade">
				{#if !applications.length}
					<div class="space-y-3 text-sm text-ink-muted">
						<p>
							{t.empty}
						</p>
						<div class="flex flex-wrap gap-3">
							{#if !hasUsableProfile}
								<a href={resolve('/app/profile')} class="btn-outline no-underline"
									>{t.goToProfile}</a
								>
							{:else}
								<a href={resolve('/app/applications/new')} class="btn-outline no-underline"
									>{t.newApplication}</a
								>
							{/if}
						</div>
					</div>
				{:else}
					<ul class="divide-y divide-rule/70 border-y border-rule/70">
						{#each applications as item (item.id)}
							<li>
								<a
									href={resolve(`/app/applications/${item.id}`)}
									class="list-row m3-state-layer flex flex-col gap-1 py-4 no-underline hover:text-accent sm:flex-row sm:items-baseline sm:justify-between"
								>
									<span class="font-medium text-ink">{item.label}</span>
									<span class="text-sm text-ink-muted">
										{joinApplicationMeta([
											item.outputs.join(', '),
											item.fit?.enabled ? copy.wizard.fitMap : '',
											item.status,
											t.approvedFacts(
												item.companyFacts.filter((f) => f.status === 'approved').length
											)
										])}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</section>
	</div>
{/if}
