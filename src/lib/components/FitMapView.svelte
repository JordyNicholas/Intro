<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ApplicationJobSpec, JobTarget } from '$lib/domain/application';
	import type { Profile } from '$lib/domain/profile';
	import { tick } from 'svelte';
	import FitReviewRow from './FitReviewRow.svelte';
	import type { FitReviewState } from '$lib/fit/review';
	import type { FitReviewDecision } from '$lib/domain/application';
	import { workspaceInspectorTransition } from '$lib/ux/workspace-motion';
	import type { FitOrigin, EvidenceRef } from '$lib/fit/fit-map';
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
		inkSignal?: boolean;
		review?: FitReviewState;
		onDecision?: (
			key: string,
			disposition: FitReviewDecision['disposition'] | '',
			note?: string
		) => void;
		onComplete?: () => void;
	};

	let {
		job,
		jobSpec = null,
		profile,
		lang = 'en',
		applicationId,
		onReady,
		inkSignal = false,
		review,
		onDecision,
		onComplete
	}: Props = $props();

	const copy = $derived(fitMapCopy(lang));
	const result = $derived(review?.result ?? fitMapResultFor(job, jobSpec, profile, lang));
	const reviewed = $derived(new Map(review?.rows.map((row) => [row.item.id, row])));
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

	let activeId = $state<string>();
	let inspector = $state<HTMLElement>();
	let returnButton: HTMLButtonElement | undefined;
	const activeEvidence = $derived(
		result.ok && activeId ? result.map.items.find((item) => item.id === activeId) : undefined
	);
	const inspectorCopy = $derived(
		lang === 'pt'
			? {
					title: 'Evidências do perfil',
					close: 'Fechar evidências',
					view: 'Ver evidências',
					requirements: 'Requisitos da vaga',
					lead: 'Compare o anúncio da vaga com as evidências do seu perfil.'
				}
			: {
					title: 'Profile evidence',
					close: 'Close evidence',
					view: 'View evidence',
					requirements: 'Role requirements',
					lead: 'Compare the posting with evidence from your profile.'
				}
	);

	function showEvidence(id: string, trigger: HTMLButtonElement) {
		returnButton = trigger;
		activeId = id;
		void tick().then(() => {
			if (activeId !== id) return;
			if (inspector) inspector.inert = false;
			inspector?.querySelector<HTMLElement>('h3')?.focus();
		});
	}

	function closeEvidence() {
		returnButton?.focus({ preventScroll: true });
		if (inspector) inspector.inert = true;
		activeId = undefined;
	}

	function handleKey(event: KeyboardEvent) {
		if (event.key === 'Escape' && activeEvidence && inspector?.contains(document.activeElement)) {
			event.preventDefault();
			closeEvidence();
		}
	}

	function sourceLabel(ref: EvidenceRef) {
		return inkSignal && (ref.heading || ref.subheading)
			? [copy.section[ref.section], ref.heading, ref.subheading].filter(Boolean).join(' · ')
			: copy.section[ref.section];
	}

	function originLabel(origin: FitOrigin): string {
		return origin === 'mustHave' ? copy.mustHave : copy.keyword;
	}
</script>

<svelte:window onkeydown={handleKey} />

<section
	class="fit-map"
	class:ink-signal-fit={inkSignal}
	aria-labelledby="fit-map-heading"
	data-fit-map={result.ok ? 'ready' : result.code}
>
	<div class="space-y-1">
		<h2 id="fit-map-heading" tabindex="-1" class="font-display text-xl font-semibold">
			{copy.title}
		</h2>
		<p class="text-sm text-ink-muted">{inkSignal ? inspectorCopy.lead : copy.lead}</p>
	</div>

	{#if !result.ok && result.code === 'jd_empty'}
		<div class="fit-map-empty" data-fit-map-empty="jd_empty" role="status">
			<p class="font-medium text-ink">{copy.emptyJdTitle}</p>
			<p class="text-sm text-ink-muted">
				{review
					? lang === 'pt'
						? 'Inclua os requisitos de uma vaga real em Contexto da empresa antes de abrir o rascunho.'
						: 'Add the requirements from a real posting in Company context before opening Draft.'
					: copy.emptyJdBody}
			</p>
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
		<div class="fit-map-split" class:with-inspector={Boolean(activeEvidence)}>
			<div class="fit-map-groups">
				{#if inkSignal}<h3 class="fit-map-requirements">{inspectorCopy.requirements}</h3>{/if}
				{#each [{ origin: 'mustHave' as const, items: mustHaveItems }, { origin: 'keyword' as const, items: keywordItems }] as group (group.origin)}
					{#if group.items.length}
						<section class="fit-map-group" aria-labelledby={`fit-map-${group.origin}`}>
							<svelte:element
								this={inkSignal ? 'h4' : 'h3'}
								id={`fit-map-${group.origin}`}
								class="fit-map-group__title"
							>
								{originLabel(group.origin)}
							</svelte:element>
							<ul class="fit-map-list">
								{#each group.items as item (item.id)}
									{@const row = reviewed.get(item.id)}
									<RequirementStatusRow
										requirement={item.term}
										status={requirementStatusFromFit(item.status)}
										{inkSignal}
										inspection={inkSignal && item.evidence.length
											? {
													label: inspectorCopy.view,
													active: activeId === item.id,
													controls: 'fit-evidence',
													onOpen: (trigger) => showEvidence(item.id, trigger)
												}
											: null}
										citation={item.evidence.map((ev) => ({
											quote: ev.quote,
											source: sourceLabel(ev.ref)
										}))}
										action={item.status === 'not_found'
											? {
													href: profileActionHref,
													label: copy.editProfile,
													hint: copy.gapAction
												}
											: null}
										{lang}
									>
										{#snippet review()}
											{#if row}
												{#key row.fingerprint}
													<FitReviewRow
														{row}
														{lang}
														save={(decision, note) => onDecision?.(row.fingerprint, decision, note)}
													/>
												{/key}
											{/if}
										{/snippet}
									</RequirementStatusRow>
								{/each}
							</ul>
						</section>
					{/if}
				{/each}
			</div>
			{#if inkSignal && activeEvidence}
				<aside
					id="fit-evidence"
					aria-labelledby="fit-evidence-heading"
					bind:this={inspector}
					class="fit-map-inspector"
					transition:workspaceInspectorTransition
				>
					<div class="fit-map-inspector__header">
						<h3 id="fit-evidence-heading" tabindex="-1">{inspectorCopy.title}</h3>
						<button type="button" class="btn-outline" onclick={closeEvidence}
							>{inspectorCopy.close}</button
						>
					</div>
					<p class="fit-map-inspector__term">{activeEvidence.term}</p>
					<ul>
						{#each activeEvidence.evidence as item, index (index)}
							<li><q>{item.quote}</q><span>{sourceLabel(item.ref)}</span></li>
						{/each}
					</ul>
				</aside>
			{/if}
		</div>
		{#if review}
			<div class="fit-review-summary">
				<p role="status" class="text-sm text-ink-muted">
					{review.complete
						? lang === 'pt'
							? 'Revisão de aderência concluída.'
							: 'Fit review complete.'
						: lang === 'pt'
							? `${review.pending} requisitos pendentes.`
							: `${review.pending} requirements pending.`}
				</p>
				{#if !review.complete}
					<button
						type="button"
						class="btn-primary"
						disabled={review.pending !== 0}
						onclick={onComplete}
					>
						{lang === 'pt' ? 'Concluir revisão de aderência' : 'Complete Fit review'}
					</button>
				{/if}
			</div>
		{/if}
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

	.ink-signal-fit {
		color: var(--intro-studio-ink);
		--font-sans: var(--intro-studio-sans);
		font-family: var(--font-sans);
	}
	.ink-signal-fit h2 {
		font: 700 clamp(1.5rem, 3.6vw, 2rem)/1.2 var(--intro-studio-serif);
	}
	.ink-signal-fit .fit-map-groups,
	.fit-map-inspector {
		min-width: 0;
		align-self: start;
		padding: clamp(0.7rem, 2.4vw, 1.3rem);
		border: 1px solid var(--intro-studio-rule);
		border-radius: var(--md-sys-shape-corner-large);
		background: var(--intro-studio-surface);
	}
	.fit-map-requirements,
	.fit-map-inspector h3 {
		margin: 0;
		font: 700 clamp(1.1rem, 2.6vw, 1.5rem)/1.3 var(--intro-studio-serif);
	}
	.ink-signal-fit .fit-map-group__title {
		color: var(--intro-studio-muted);
	}
	.fit-map-split {
		display: grid;
		gap: 1rem;
		min-width: 0;
	}
	@media (min-width: 960px) {
		.fit-map-split.with-inspector {
			grid-template-columns: minmax(0, 1fr) minmax(15rem, 0.52fr);
		}
	}
	.fit-map-inspector {
		background: var(--intro-studio-inset);
	}
	.fit-map-inspector__header {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		align-items: center;
		justify-content: space-between;
	}
	.fit-map-inspector__term {
		margin-block: 0.8rem 0.35rem;
		font-weight: 700;
	}
	.fit-map-inspector ul {
		display: grid;
		gap: 0.8rem;
		padding: 0;
		margin: 0;
		list-style: none;
	}
	.fit-map-inspector li {
		overflow-wrap: anywhere;
	}
	.fit-map-inspector li span {
		display: block;
		color: var(--intro-studio-muted);
		font-size: 0.83rem;
	}
</style>
