<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
	import type { Profile } from '$lib/domain/profile';
	import type { FitOrigin } from '$lib/fit/fit-map';
	import RequirementStatusRow from '$lib/components/RequirementStatusRow.svelte';
	import { requirementStatusFromFit } from '$lib/ui/requirement-row';
	import { fitMapCopy, fitMapResultFor, type FitMapViewLang } from '$lib/ui/fit-map-view';

	type Props = {
		job: JobTarget;
		jobSpec?: ApplicationJobSpec | null;
		profile: Profile | null | undefined;
		lang?: FitMapViewLang;
		applicationId: string;
		onReady?: () => void;
	};

	let { job, jobSpec = null, profile, lang = 'en', applicationId, onReady }: Props = $props();

	const copy = $derived(fitMapCopy(lang));
	const result = $derived(fitMapResultFor(job, jobSpec, profile, lang));
	const mustHaveItems = $derived(
		result.ok ? result.map.items.filter((item) => item.origin === 'mustHave') : []
	);
	const keywordItems = $derived(
		result.ok ? result.map.items.filter((item) => item.origin === 'keyword') : []
	);
	const profileActionHref = $derived(
		`/app/profile?return=/app/applications/${applicationId}` as `/app/profile?return=${string}`
	);

	$effect(() => {
		if (result.ok) onReady?.();
	});

	function originLabel(origin: FitOrigin): string {
		return origin === 'mustHave' ? copy.mustHave : copy.keyword;
	}
</script>

<section
	class="fit-map"
	aria-labelledby="fit-map-heading"
	data-fit-map={result.ok ? 'ready' : result.code}
>
	<div class="space-y-1">
		<h2 id="fit-map-heading" class="font-display text-xl font-semibold">{copy.title}</h2>
		<p class="text-sm text-ink-muted">{copy.lead}</p>
	</div>

	{#if !result.ok && result.code === 'jd_empty'}
		<div class="fit-map-empty" data-fit-map-empty="jd_empty" role="status">
			<p class="font-medium text-ink">{copy.emptyJdTitle}</p>
			<p class="text-sm text-ink-muted">{copy.emptyJdBody}</p>
		</div>
	{:else if !result.ok}
		<div class="fit-map-empty" data-fit-map-empty="profile_empty" role="status">
			<p class="font-medium text-ink">{copy.emptyProfileTitle}</p>
			<p class="text-sm text-ink-muted">{copy.emptyProfileBody}</p>
			<a class="btn-outline no-underline self-start" href={resolve(profileActionHref)}
				>{copy.editProfile}</a
			>
		</div>
	{:else}
		<p class="text-xs text-ink-muted" data-fit-map="provenance">{copy.provenance}</p>
		<div class="fit-map-groups">
			{#each [{ origin: 'mustHave' as const, items: mustHaveItems }, { origin: 'keyword' as const, items: keywordItems }] as group (group.origin)}
				{#if group.items.length}
					<section class="fit-map-group" aria-labelledby={`fit-map-${group.origin}`}>
						<h3 id={`fit-map-${group.origin}`} class="fit-map-group__title">
							{originLabel(group.origin)}
						</h3>
						<ul class="fit-map-list">
							{#each group.items as item (item.id)}
								<RequirementStatusRow
									requirement={item.term}
									status={requirementStatusFromFit(item.status)}
									citation={item.evidence.map((ev) => ({
										quote: ev.quote,
										source: copy.section[ev.ref.section]
									}))}
									action={item.status === 'not_found'
										? {
												href: profileActionHref,
												label: copy.editProfile,
												hint: copy.gapAction
											}
										: null}
									{lang}
								/>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
		</div>
	{/if}
</section>

<style>
	.fit-map {
		display: grid;
		gap: 1rem;
		min-width: 0;
		max-width: 100%;
	}

	.fit-map-empty {
		display: grid;
		gap: 0.75rem;
		min-width: 0;
		padding: 0.75rem 1rem;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-medium);
		background: var(--canvas);
	}

	.fit-map-groups {
		display: grid;
		gap: 1.25rem;
		min-width: 0;
	}

	.fit-map-group__title {
		margin: 0 0 0.5rem;
		font-family: var(--font-sans);
		font-size: var(--md-sys-typescale-title-small-size);
		font-weight: 600;
		color: var(--ink);
	}

	.fit-map-list {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
