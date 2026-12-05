<script lang="ts">
	import { getContext, onMount } from 'svelte';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';
	import {
		applyResolvedTheme,
		cycleThemePreference,
		loadThemePreference,
		resolveTheme,
		saveThemePreference,
		systemPrefersDark,
		type ThemePreference
	} from '$lib/ux/theme';

	let { previewPreference }: { previewPreference?: ThemePreference } = $props();

	let preference = $state<ThemePreference>('system');
	let resolved = $state<'light' | 'dark'>('light');

	const previewing = $derived(previewPreference !== undefined);

	$effect.pre(() => {
		if (previewPreference === undefined) return;
		preference = previewPreference;
		resolved = resolveTheme(previewPreference, false);
	});

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));

	function label(value: ThemePreference): string {
		return copy.theme[value];
	}

	function sync(next: ThemePreference) {
		preference = next;
		resolved = resolveTheme(next);
		if (previewing) return;
		applyResolvedTheme(resolved);
		saveThemePreference(next);
	}

	function onToggle() {
		if (previewing) return;
		sync(cycleThemePreference(preference));
	}

	onMount(() => {
		if (previewing) return;
		sync(loadThemePreference());
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => {
			if (preference === 'system') {
				resolved = resolveTheme('system', mq.matches);
				applyResolvedTheme(resolved);
			}
		};
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	const nextLabel = $derived(label(cycleThemePreference(preference)));
	const aria = $derived(
		copy.chrome.theme(
			label(preference),
			preference === 'system'
				? ` (${systemPrefersDark() ? copy.theme.dark : copy.theme.light})`
				: '',
			nextLabel
		)
	);
</script>

<button
	type="button"
	class="theme-toggle studio-header-control m3-state-layer"
	onclick={onToggle}
	aria-label={aria}
	title={aria}
>
	{#if preference === 'system'}
		<svg class="theme-toggle__icon" viewBox="0 0 24 24" aria-hidden="true">
			<rect
				x="3"
				y="4"
				width="18"
				height="12"
				rx="1.5"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
			/>
			<path
				d="M8 20h8"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				stroke-linecap="round"
			/>
			<path
				d="M12 16v4"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				stroke-linecap="round"
			/>
		</svg>
	{:else if preference === 'light'}
		<svg class="theme-toggle__icon" viewBox="0 0 24 24" aria-hidden="true">
			<circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="1.6" />
			<path
				d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6.1 6.1l1.6 1.6M16.3 16.3l1.6 1.6M6.1 17.9l1.6-1.6M16.3 7.7l1.6-1.6"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				stroke-linecap="round"
			/>
		</svg>
	{:else}
		<svg class="theme-toggle__icon" viewBox="0 0 24 24" aria-hidden="true">
			<path
				d="M15.2 3.2a8.5 8.5 0 1 0 5.6 14.8A7 7 0 0 1 15.2 3.2Z"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				stroke-linejoin="round"
			/>
		</svg>
	{/if}
	<span class="theme-toggle__label">{label(preference)}</span>
</button>

<style>
	.theme-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		overflow: hidden;
		padding: 0.35rem 0.55rem;
		border: 1px solid var(--rule);
		border: 1px solid color-mix(in srgb, var(--rule) 80%, transparent);
		border-radius: var(--md-sys-shape-corner-full);
		background: var(--surface);
		background: color-mix(in srgb, var(--surface) 70%, transparent);
		color: var(--ink-muted);
		font-family: var(--font-sans);
		font-size: 0.8rem;
		letter-spacing: 0.04em;
	}

	.theme-toggle:hover {
		color: var(--ink);
		border-color: var(--accent);
	}

	.theme-toggle__icon {
		width: 1.05rem;
		height: 1.05rem;
		flex-shrink: 0;
	}

	.theme-toggle__label {
		display: none;
	}

	@media (min-width: 390px) {
		.theme-toggle__label {
			display: inline;
		}
	}
</style>
