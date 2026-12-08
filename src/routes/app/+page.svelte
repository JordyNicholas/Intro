<script module lang="ts">
	import type {
		ApplicationFilters,
		ListSort,
		ListStatus,
		PageSize
	} from '$lib/job/application-list';
	type ListReturn = {
		query: string;
		filters: ApplicationFilters;
		sort: ListSort;
		status: ListStatus | 'all';
		page: number;
		size: PageSize;
		focus: string | undefined;
		scroll: number;
	};
	// Only used in the browser; no searches or filters enter URLs or persistent storage.
	let listReturn: ListReturn | undefined;
</script>

<script lang="ts">
	import ActionIcon from '$lib/components/ui/ActionIcon.svelte';
	import DatePicker from '$lib/components/ui/DatePicker.svelte';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getContext, onMount, tick } from 'svelte';
	import { loadConnection, connectionLabel } from '$lib/ai/connection-store';
	import { loadProfile } from '$lib/profile/store';
	import { PROFILE_HYDRATED_EVENT } from '$lib/profile/slots';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import { applicationListCopy } from '$lib/ux/application-list-copy';
	import { listApplications } from '$lib/job/store';
	import { loadWizardDraft } from '$lib/job/wizard-draft';
	import { workspaceTransitionSettled } from '$lib/ux/view-transition';
	import {
		applicationRows,
		emptyFilters,
		hasDateFilter,
		pageSize,
		pageSizes,
		toApplicationSummary,
		type ApplicationSummary
	} from '$lib/job/application-list';
	import type { AiConnection } from '$lib/domain/ai-connection';

	let connection = $state<AiConnection | null>(null);
	let applications = $state.raw<ApplicationSummary[]>([]);
	let hasDraft = $state(false);
	let ready = $state(false);
	let query = $state('');
	let filters = $state.raw(emptyFilters());
	let pending = $state(emptyFilters());
	let sort = $state<ListSort>('updated');
	let status = $state<ListStatus | 'all'>('all');
	let current = $state(1);
	let size = $state<PageSize>(20);
	let invalidDates = $state(false);
	let dialog: HTMLDialogElement;
	let filterToggle = $state<HTMLButtonElement>();
	let resultsBody: HTMLUListElement | undefined = $state();
	let heading: HTMLHeadingElement;
	let animation: Animation | undefined;

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	let profile = $derived(loadProfile(studioLang.current));
	const t = $derived(studioCopy(studioLang.current).home);
	const ui = $derived(applicationListCopy(studioLang.current));
	const dateFormat = $derived(
		new Intl.DateTimeFormat(studioLang.current === 'pt' ? 'pt-BR' : 'en', { dateStyle: 'medium' })
	);
	const hasUsableProfile = $derived(
		Boolean(profile?.identity.fullName?.trim() || profile?.experience.length)
	);
	const profileLabel = $derived(
		profile?.identity.fullName?.trim() || (profile ? t.unnamed : t.noProfile)
	);
	const rows = $derived(applicationRows(applications, { query, filters, sort, status }));
	const pageCount = $derived(Math.max(1, Math.ceil(rows.length / size)));
	const visiblePage = $derived(Math.min(current, pageCount));
	const offset = $derived((visiblePage - 1) * size);
	const visibleRows = $derived(rows.slice(offset, offset + size));
	const dateTag = $derived(
		!hasDateFilter(filters)
			? ''
			: filters.range === 'custom'
				? `${ui[filters.field]}: ${[filters.from, filters.to].filter(Boolean).join(' – ')}`
				: `${ui[filters.field]}: ${ui[filters.range]}`
	);
	const tags = $derived(
		[
			filters.company && `${ui.company}: ${filters.company}`,
			filters.position && `${ui.position}: ${filters.position}`,
			dateTag
		].filter(Boolean)
	);
	const statuses = ['all', 'progress', 'fit', 'generated'] as const;

	onMount(() => {
		connection = loadConnection();
		profile = loadProfile();
		applications = listApplications().map(toApplicationSummary);
		hasDraft = Boolean(loadWizardDraft());
		ready = true;
		if (!connection) void goto(resolve('/setup/ai'));
		const onProfileHydrated = () => {
			profile = loadProfile(studioLang.current);
		};
		window.addEventListener(PROFILE_HYDRATED_EVENT, onProfileHydrated);
		return () => {
			animation?.cancel();
			window.removeEventListener(PROFILE_HYDRATED_EVENT, onProfileHydrated);
		};
	});

	beforeNavigate(({ to, willUnload }) => {
		if (willUnload || !to?.route.id || to.route.id !== '/app/applications/[id]') return;
		listReturn = {
			query,
			filters,
			sort,
			status,
			page: visiblePage,
			size,
			focus: to.params?.id,
			scroll: window.scrollY
		};
	});

	afterNavigate(({ from }) => {
		if (from?.route.id !== '/app/applications/[id]' || !listReturn) return;
		const saved = listReturn;
		listReturn = undefined;
		query = saved.query;
		filters = saved.filters;
		sort = saved.sort;
		status = saved.status;
		current = saved.page;
		size = saved.size;
		void Promise.all([tick(), workspaceTransitionSettled()]).then(() =>
			requestAnimationFrame(() => {
				if (!heading?.isConnected) return;
				const row = Array.from(
					resultsBody?.querySelectorAll<HTMLAnchorElement>('a[data-application-id]') ?? []
				).find((link) => link.dataset.applicationId === saved.focus);
				(row ?? heading).focus({ preventScroll: true });
				window.scrollTo(0, saved.scroll);
			})
		);
	});

	function animateResults(direction = 1) {
		void tick().then(() => {
			if (!resultsBody?.isConnected) return;
			animation?.cancel();
			if (
				matchMedia('(prefers-reduced-motion: reduce)').matches ||
				typeof resultsBody.animate !== 'function'
			)
				return;
			animation = resultsBody.animate(
				[
					{ opacity: 0.76, transform: `translateX(${direction * 8}px)` },
					{ opacity: 1, transform: 'translateX(0)' }
				],
				{ duration: 160, easing: 'cubic-bezier(.2,.65,.3,1)' }
			);
		});
	}

	function setPage(value: number) {
		const direction = value < visiblePage ? -1 : 1;
		current = value;
		animateResults(direction);
		void tick().then(() => {
			const active = document.activeElement;
			if (active instanceof HTMLButtonElement && active.disabled) {
				const alternate = direction > 0 ? 'applications-previous' : 'applications-next';
				document.getElementById(alternate)?.focus();
			}
		});
	}

	function openFilters() {
		pending = { ...filters };
		invalidDates = false;
		dialog.showModal();
		dialog.querySelector<HTMLInputElement>('input')?.focus();
	}

	function applyFilters(event: SubmitEvent) {
		event.preventDefault();
		const next = { ...pending, company: pending.company.trim(), position: pending.position.trim() };
		if (!hasDateFilter(next)) next.range = 'any';
		if (next.range !== 'custom') {
			next.from = '';
			next.to = '';
		}
		if (next.from && next.to && next.from > next.to) {
			invalidDates = true;
			dialog.querySelector<HTMLInputElement>('#applications-date-to')?.focus();
			return;
		}
		filters = next;
		current = 1;
		dialog.close();
		animateResults();
	}

	function clearFilters() {
		const changed = tags.length > 0;
		filters = emptyFilters();
		dialog.close();
		if (changed) {
			current = 1;
			animateResults();
		}
	}

	function displayDate(value: string) {
		const date = new Date(value);
		return Number.isNaN(date.valueOf()) ? '—' : dateFormat.format(date);
	}
</script>

<svelte:head><title>{t.title}</title></svelte:head>

<div class="applications-page w-full">
	<div class="applications-header">
		<div>
			<p class="applications-kicker">{t.eyebrow}</p>
			<h1 bind:this={heading} tabindex="-1" data-notice-focus>{t.heading}</h1>
			{#if ready && connection}<p class="text-sm text-ink-muted">
					{t.connection(connectionLabel(connection, studioLang.current), profileLabel)}
				</p>{/if}
		</div>
		{#if ready && connection}
			<div class="flex flex-wrap gap-2">
				<a
					href={resolve(hasUsableProfile ? '/app/applications/new' : '/app/profile')}
					class="btn-primary no-underline"
					class:action-add={hasUsableProfile && !hasDraft}
				>
					{#if hasUsableProfile && !hasDraft}<ActionIcon kind="add" />{/if}
					{hasUsableProfile ? (hasDraft ? t.continueDraft : t.newApplication) : t.importFirst}
				</a>
				<a href={resolve('/app/templates')} class="btn-outline no-underline">{t.browseTemplates}</a>
			</div>
		{/if}
	</div>

	{#if !ready}
		<section aria-busy="true" aria-label={t.recent}>
			<div class="list-skeleton"><span class="list-skeleton__row" aria-hidden="true"></span></div>
		</section>
	{:else if connection}
		{#if applications.length === 0}
			<p class="applications-panel text-ink-muted">{t.empty}</p>
		{:else}
			<div class="applications-panel applications-controls">
				<label class="applications-search"
					>{ui.search}
					<input
						class="field-input"
						type="search"
						bind:value={query}
						oninput={() => (current = 1)}
					/>
				</label>
				<label
					>{ui.sort}
					<select
						class="field-input"
						bind:value={sort}
						onchange={() => {
							current = 1;
							animateResults();
						}}
					>
						<option value="updated">{ui.updated}</option>
						<option value="created">{ui.created}</option>
						<option value="position">{ui.position}</option>
					</select>
				</label>
				<button
					bind:this={filterToggle}
					type="button"
					class:filters-active={tags.length > 0}
					class="btn-outline"
					aria-haspopup="dialog"
					aria-label={tags.length ? ui.applied(tags.length) : ui.filters}
					onclick={openFilters}
				>
					{#if tags.length}<span aria-hidden="true">✓</span>{/if}
					{ui.filters}{tags.length ? ` (${tags.length})` : ''}
				</button>
			</div>
			<div class="applications-status" role="group" aria-label={ui.status}>
				{#each statuses as value (value)}
					<button
						type="button"
						class="chip-btn"
						class:filters-active={status === value}
						aria-pressed={status === value}
						onclick={() => {
							if (status !== value) {
								status = value;
								current = 1;
								animateResults();
							}
						}}
					>
						{#if status === value && value !== 'all'}<span aria-hidden="true">✓</span>{/if}
						{ui[value]}
					</button>
				{/each}
			</div>
			{#if tags.length}
				<ul class="applications-tags" aria-label={ui.filters}>
					{#each tags as tag (tag)}<li>{tag}</li>{/each}
				</ul>
			{/if}
			<div class="applications-panel applications-results">
				<p class="applications-range" aria-live="polite" aria-atomic="true">
					{rows.length
						? ui.results(offset + 1, offset + visibleRows.length, rows.length)
						: ui.noMatch}
				</p>
				<ul bind:this={resultsBody} class="applications-rows" aria-label={t.heading}>
					{#each visibleRows as row (row.id)}
						<li>
							<a
								href={resolve('/app/applications/[id]', { id: row.id })}
								data-application-id={row.id}
							>
								<span class="applications-position"
									><strong>{row.position}</strong>{#if row.company}<small>{row.company}</small
										>{/if}</span
								>
								<span class="applications-badge">{ui[row.status]}</span>
								<time datetime={row.updated} title={ui.updated}>{displayDate(row.updated)}</time>
							</a>
						</li>
					{/each}
				</ul>
				<div class="applications-footer">
					<label
						>{ui.pageSize}
						<select
							class="field-input"
							value={size}
							onchange={(e) => {
								size = pageSize(Number(e.currentTarget.value));
								current = 1;
								animateResults();
							}}
						>
							{#each pageSizes as value (value)}<option {value}>{value}</option>{/each}
						</select>
					</label>
					{#if pageCount > 1}
						<nav aria-label={ui.page(visiblePage, pageCount)}>
							<button
								id="applications-previous"
								class="btn-outline"
								type="button"
								disabled={visiblePage <= 1}
								onclick={() => setPage(visiblePage - 1)}>{ui.previous}</button
							>
							<span>{ui.page(visiblePage, pageCount)}</span>
							<button
								id="applications-next"
								class="btn-outline"
								type="button"
								disabled={visiblePage >= pageCount}
								onclick={() => setPage(visiblePage + 1)}>{ui.next}</button
							>
						</nav>
					{/if}
				</div>
			</div>
		{/if}
	{/if}
	<dialog
		bind:this={dialog}
		class="applications-dialog"
		aria-labelledby="applications-filter-heading"
		onclose={() => filterToggle?.focus()}
	>
		<form onsubmit={applyFilters}>
			<div class="applications-dialog-heading">
				<h2 id="applications-filter-heading">{ui.filterHeading}</h2>
				<button class="btn-outline" type="button" onclick={() => dialog.close()}>{ui.close}</button>
			</div>
			<div class="applications-filter-grid">
				<label
					>{ui.company}<input
						class="field-input"
						type="search"
						bind:value={pending.company}
					/></label
				>
				<label
					>{ui.position}<input
						class="field-input"
						type="search"
						bind:value={pending.position}
					/></label
				>
				<label
					>{ui.dateField}
					<select class="field-input" bind:value={pending.field}>
						<option value="updated">{ui.updated}</option><option value="created"
							>{ui.created}</option
						>
					</select>
				</label>
				<label
					>{ui.dateRange}
					<select
						class="field-input"
						bind:value={pending.range}
						onchange={() => (invalidDates = false)}
					>
						<option value="any">{ui.any}</option><option value="week">{ui.week}</option>
						<option value="month">{ui.month}</option><option value="custom">{ui.custom}</option>
					</select>
				</label>
				{#if pending.range === 'custom'}
					<DatePicker
						label={ui.from}
						lang={studioLang.current}
						precision="day"
						bind:value={pending.from}
						onchange={() => (invalidDates = false)}
					/>
					<DatePicker
						id="applications-date-to"
						label={ui.to}
						lang={studioLang.current}
						precision="day"
						bind:value={pending.to}
						invalid={invalidDates}
						onchange={() => (invalidDates = false)}
					/>
				{/if}
			</div>
			{#if invalidDates}<p role="alert" class="text-ink">{ui.dateError}</p>{/if}
			<div class="applications-dialog-actions">
				<button class="btn-outline" type="button" onclick={clearFilters}>{ui.clear}</button>
				<button class="btn-primary" type="submit">{ui.apply}</button>
			</div>
		</form>
	</dialog>
</div>

<style>
	.applications-page {
		--ink: var(--intro-studio-ink);
		--ink-muted: var(--intro-studio-muted);
		--surface: var(--intro-studio-surface);
		--canvas: var(--intro-studio-canvas);
		--rule: var(--intro-studio-rule);
		--accent: var(--intro-studio-action);
		--accent-soft: var(--intro-studio-selection);
		--on-accent: var(--intro-studio-on-action);
		--font-sans: var(--intro-studio-sans);
		font-family: var(--intro-studio-sans);
		color: var(--ink);
		background: var(--canvas);
		padding: clamp(14px, 4vw, 52px);
		min-height: 100%;
		flex: 1;
		overflow-x: clip;
	}
	.applications-header,
	.applications-controls,
	.applications-footer,
	.applications-footer nav,
	.applications-dialog-heading,
	.applications-dialog-actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
	}
	.applications-header {
		margin-bottom: 24px;
	}
	.applications-header h1,
	.applications-dialog h2 {
		font-family: var(--intro-studio-serif);
		line-height: 1.2;
		margin: 0;
	}
	.applications-header h1 {
		font-size: clamp(1.8rem, 4vw, 3rem);
		font-weight: 700;
	}
	.applications-dialog h2 {
		font-size: 1.35rem;
		font-weight: 700;
	}
	.applications-kicker {
		color: var(--accent);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		margin: 0 0 6px;
	}
	.applications-panel {
		padding: 14px;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-large);
		background: var(--surface);
	}
	.applications-controls {
		align-items: end;
	}
	.applications-search {
		flex: 1 1 220px;
	}
	.applications-controls label,
	.applications-filter-grid label {
		display: grid;
		gap: 4px;
		font-size: 0.85rem;
		font-weight: 600;
	}
	.applications-page :is(input, select) {
		min-width: 0;
		width: 100%;
		font-family: inherit;
	}
	.applications-controls button {
		align-self: end;
	}
	.applications-status,
	.applications-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 14px 0;
	}
	.applications-tags {
		list-style: none;
		padding: 0;
	}
	.applications-tags li,
	.applications-badge {
		padding: 5px 8px;
		border-radius: var(--md-sys-shape-corner-small);
		background: var(--intro-studio-selection);
		color: var(--accent);
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}
	.applications-page button.filters-active {
		background: var(--intro-studio-action);
		color: var(--intro-studio-on-action);
		border-color: var(--accent);
	}
	.applications-results {
		padding: 0;
		overflow: hidden;
	}
	.applications-range {
		padding: 12px 14px;
		margin: 0;
		font-size: 0.85rem;
		color: var(--ink-muted);
	}
	.applications-rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.applications-rows li {
		border-top: 1px solid var(--rule);
	}
	.applications-rows a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 8.5rem) minmax(0, 8.5rem);
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		text-decoration: none;
		color: var(--ink);
	}
	.applications-rows a:hover,
	.applications-rows a:focus-visible {
		background: var(--intro-studio-inset);
	}
	.applications-rows a:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.applications-position {
		overflow-wrap: anywhere;
	}
	.applications-position small {
		display: block;
		color: var(--ink-muted);
	}
	.applications-badge {
		justify-self: start;
	}
	.applications-rows time {
		font-size: 0.85rem;
		color: var(--ink-muted);
	}
	.applications-footer {
		padding: 12px 14px;
		border-top: 1px solid var(--rule);
		font-size: 0.85rem;
	}
	.applications-footer label {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.applications-footer select {
		width: auto;
	}
	.applications-dialog {
		background: var(--surface);
		color: var(--ink);
		padding: clamp(12px, 4vw, 22px);
		width: min(94vw, 520px);
		max-height: 88dvh;
		border: 1px solid var(--rule);
		border-radius: var(--md-sys-shape-corner-large);
	}
	.applications-dialog::backdrop {
		background: var(--backdrop);
	}
	.applications-filter-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 12px;
		margin-block: 16px;
	}
	.applications-filter-grid :is(input, select) {
		background: var(--intro-studio-inset);
	}
	@media (max-width: 560px) {
		.applications-rows a {
			grid-template-columns: minmax(0, 1fr) minmax(0, 7rem);
			gap: 6px 10px;
		}
		.applications-position {
			grid-column: 1/-1;
		}
		.applications-footer nav {
			justify-content: start;
		}
	}
</style>
