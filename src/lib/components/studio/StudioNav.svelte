<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const links = [
		{ href: '/app', label: 'Applications', match: (p: string) => p === '/app' },
		{
			href: '/app/profile',
			label: 'Profile',
			match: (p: string) => p.startsWith('/app/profile')
		},
		{
			href: '/app/templates',
			label: 'Templates',
			match: (p: string) => p.startsWith('/app/templates')
		},
		{
			href: '/setup/ai',
			label: 'Connection',
			match: (p: string) => p.startsWith('/setup')
		}
	] as const;
</script>

<nav class="studio-nav" aria-label="Studio">
	<ul class="studio-nav__list">
		{#each links as link (link.href)}
			<li>
				<a
					href={resolve(link.href)}
					class="studio-nav__link no-underline {link.match(page.url.pathname)
						? 'studio-nav__link--active'
						: ''}"
					aria-current={link.match(page.url.pathname) ? 'page' : undefined}
				>
					{link.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.studio-nav {
		border-bottom: 1px solid color-mix(in srgb, var(--rule) 70%, transparent);
		/* Horizontal scroll on narrow viewports instead of wrap crush */
		overflow-x: auto;
		-webkit-overflow-scrolling: touch;
		scrollbar-width: thin;
	}

	.studio-nav__list {
		display: flex;
		flex-wrap: nowrap;
		align-items: stretch;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
		min-height: 2.75rem; /* 44px touch row */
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
		transition:
			color 0.15s ease,
			border-color 0.15s ease;
	}

	.studio-nav__link:hover {
		color: var(--ink);
	}

	.studio-nav__link--active {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}

	@media (min-width: 640px) {
		.studio-nav__list {
			gap: 0.35rem;
		}
		.studio-nav__link {
			padding-inline: 0.65rem;
		}
	}
</style>
