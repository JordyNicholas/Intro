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
	<ul class="flex flex-wrap items-center gap-x-5 gap-y-2">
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
	}

	.studio-nav__link {
		display: inline-block;
		padding: 0.65rem 0;
		font-size: 0.95rem;
		color: var(--ink-muted);
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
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
</style>
