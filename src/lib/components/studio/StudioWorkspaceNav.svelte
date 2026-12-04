<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	let { orientation = 'horizontal' }: { orientation?: 'horizontal' | 'vertical' } = $props();
	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));
	const pt = $derived(studioLang.current === 'pt');
	const browse = $derived(pt ? 'Explorar' : 'Browse');
	let expanded = $state(false);
	let drawer = $state<HTMLDialogElement>();

	const links = [
		{
			href: '/app',
			key: 'applications',
			icon: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-11 0v2h4v-2 M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z'
		},
		{
			href: '/app/profile',
			key: 'profile',
			icon: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
		},
		{
			href: '/app/templates',
			key: 'templates',
			icon: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 6h8m-8 5h6'
		}
	] as const;

	function active(href: string) {
		const path = page.url.pathname;
		return href === '/app' ? path === href || path.startsWith('/app/applications/') : path === href;
	}

	onMount(() => {
		if (orientation === 'vertical') return;
		const breakpoint = matchMedia('(min-width: 768px)');
		const closeOnWide = () => {
			if (breakpoint.matches && drawer?.open) drawer.close();
		};
		breakpoint.addEventListener?.('change', closeOnWide);
		return () => breakpoint.removeEventListener?.('change', closeOnWide);
	});
</script>

{#snippet navigation(compact: boolean)}
	<nav aria-label={copy.chrome.navAria}>
		<ul>
			{#each links as link (link.href)}
				{@const fullLabel = copy.chrome[link.key]}
				{@const visibleLabel =
					compact && link.key === 'applications' ? (pt ? 'Vagas' : 'Work') : fullLabel}
				<li>
					<a
						href={resolve(link.href)}
						class:active={active(link.href)}
						aria-label={visibleLabel !== fullLabel ? `${visibleLabel}: ${fullLabel}` : undefined}
						title={compact ? fullLabel : undefined}
						aria-current={page.url.pathname === link.href
							? 'page'
							: active(link.href)
								? 'location'
								: undefined}
						onclick={() => {
							if (drawer?.open) drawer.close();
						}}
					>
						<svg
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.65"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"><path d={link.icon} /></svg
						>
						<span>{visibleLabel}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/snippet}

{#if orientation === 'vertical'}
	<div class="studio-rail-content" class:expanded>
		{@render navigation(!expanded)}
		<button
			type="button"
			class="rail-toggle"
			aria-expanded={expanded}
			aria-label={expanded
				? pt
					? 'Recolher navegação'
					: 'Collapse navigation'
				: pt
					? 'Expandir navegação'
					: 'Expand navigation'}
			onclick={() => (expanded = !expanded)}
		>
			<svg
				width="22"
				height="22"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.65"
				stroke-linecap="round"
				aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg
			>
		</button>
	</div>
{:else}
	<button
		type="button"
		class="btn-outline studio-browse"
		aria-haspopup="dialog"
		onclick={() => drawer?.showModal()}>{browse}</button
	>
	<dialog bind:this={drawer} class="studio-drawer" aria-labelledby="studio-drawer-title">
		<div class="drawer-heading">
			<h2 id="studio-drawer-title">{browse}</h2>
			<button type="button" class="rail-toggle" onclick={() => drawer?.close()}
				>{pt ? 'Fechar' : 'Close'}</button
			>
		</div>
		{@render navigation(false)}
	</dialog>
{/if}

<style>
	.studio-rail-content,
	.studio-drawer {
		background: var(--intro-rail);
		color: var(--intro-rail-ink);
		font-family: var(--intro-studio-sans);
	}
	.studio-rail-content {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 12px;
		box-sizing: border-box;
		width: 82px;
		height: 100%;
		padding: 10px 6px;
		overflow-y: auto;
		border-inline-end: 1px solid var(--intro-rail-line);
	}
	.studio-rail-content.expanded {
		width: 184px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	a,
	.rail-toggle {
		display: flex;
		align-items: center;
		gap: 7px;
		color: inherit;
		background: transparent;
		border: 1px solid transparent;
		border-radius: var(--md-sys-shape-corner-medium);
		min-height: 44px;
		text-decoration: none;
	}
	a {
		padding: 8px 12px;
		font-weight: 600;
	}
	a svg {
		flex: none;
	}
	a.active,
	a:hover,
	.rail-toggle:hover {
		background: var(--intro-rail-active);
	}
	a.active {
		border-color: var(--intro-rail-line);
	}
	a:focus-visible,
	.rail-toggle:focus-visible {
		outline: 2px solid var(--intro-rail-focus);
		outline-offset: -2px;
	}
	.studio-rail-content:not(.expanded) a {
		flex-direction: column;
		justify-content: center;
		text-align: center;
		padding: 8px 2px;
		min-height: 62px;
		font-size: 11px;
		line-height: 1.2;
		overflow-wrap: normal;
	}
	.studio-rail-content:not(.expanded) a span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rail-toggle {
		justify-content: center;
		width: 100%;
		padding: 6px 10px;
	}
	.studio-browse {
		margin: 0 0 7px;
	}
	.studio-drawer {
		padding: 12px;
		margin: auto 0 auto 0;
		width: min(90vw, 360px);
		max-height: 100dvh;
		border: 1px solid var(--intro-rail-line);
		border-radius: 0 var(--md-sys-shape-corner-large) var(--md-sys-shape-corner-large) 0;
	}
	.studio-drawer::backdrop {
		background: var(--backdrop);
	}
	.drawer-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		border-bottom: 1px solid var(--intro-rail-line);
		margin-bottom: 8px;
		padding-bottom: 8px;
	}
	.drawer-heading h2 {
		font-size: 1.2rem;
		margin: 0;
	}
	.drawer-heading .rail-toggle {
		width: auto;
	}
	@media (prefers-reduced-motion: no-preference) {
		.studio-drawer[open] {
			animation: drawer-in 160ms cubic-bezier(0.2, 0.65, 0.3, 1);
		}
	}
	@keyframes drawer-in {
		from {
			opacity: 0.76;
			transform: translateX(-8px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
</style>
