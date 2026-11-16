<script lang="ts">
	import { getContext } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	type Props = {
		/** vertical = desktop left rail; horizontal = mobile top strip */
		orientation?: 'horizontal' | 'vertical';
	};

	let { orientation = 'horizontal' }: Props = $props();

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));

	const links = [
		{ href: '/app', key: 'applications', match: (p: string) => p === '/app' },
		{
			href: '/app/profile',
			key: 'profile',
			match: (p: string) => p.startsWith('/app/profile')
		},
		{
			href: '/app/templates',
			key: 'templates',
			match: (p: string) => p.startsWith('/app/templates')
		}
	] as const;
</script>

<nav
	class="studio-nav"
	class:studio-nav--vertical={orientation === 'vertical'}
	aria-label={copy.chrome.navAria}
>
	{#if orientation === 'vertical'}
		<p class="studio-nav__eyebrow">{copy.chrome.studio}</p>
	{/if}
	<ul class="studio-nav__list">
		{#each links as link (link.href)}
			<li>
				<a
					href={resolve(link.href)}
					class="studio-nav__link m3-state-layer no-underline {link.match(page.url.pathname)
						? 'studio-nav__link--active'
						: ''}"
					aria-current={link.match(page.url.pathname) ? 'page' : undefined}
				>
					{copy.chrome[link.key]}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.studio-nav {
		border-bottom: 1px solid var(--rule);
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		scrollbar-width: thin;
	}

	.studio-nav--vertical {
		border-bottom: 0;
		border-right: 1px solid var(--rule);
		overflow-x: visible;
		height: 100%;
		padding: 1.25rem 0.75rem 1.5rem;
		background: var(--surface);
	}

	.studio-nav__eyebrow {
		margin: 0 0.65rem 0.75rem;
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--accent);
	}

	.studio-nav__list {
		display: flex;
		flex-wrap: nowrap;
		align-items: stretch;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		min-height: 2.75rem;
	}

	.studio-nav--vertical .studio-nav__list {
		flex-direction: column;
		min-height: 0;
		gap: 0.15rem;
	}

	.studio-nav__link {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding: 0.5rem 0.85rem;
		font-size: 0.95rem;
		color: var(--ink-muted);
		border-bottom: 2px solid transparent;
		white-space: nowrap;
	}

	.studio-nav--vertical .studio-nav__link {
		width: 100%;
		border-bottom: 0;
		border-left: 2px solid transparent;
		border-radius: 0;
		padding-inline: 0.75rem;
	}

	.studio-nav__link:hover {
		color: var(--ink);
	}

	.studio-nav__link--active {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}

	.studio-nav--vertical .studio-nav__link--active {
		border-bottom-color: transparent;
		border-left-color: var(--accent);
		background: var(--accent-soft);
		background: color-mix(in srgb, var(--accent) 8%, transparent);
	}

	@media (min-width: 640px) {
		.studio-nav:not(.studio-nav--vertical) .studio-nav__list {
			gap: 0.35rem;
		}
		.studio-nav:not(.studio-nav--vertical) .studio-nav__link {
			padding-inline: 0.65rem;
		}
	}
</style>
