<script lang="ts">
	import { getContext } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	let { chrome = false }: { chrome?: boolean } = $props();

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));

	function setLang(next: ApplicationLang) {
		if (next === studioLang.current) return;
		studioLang.current = next;
	}
</script>

<div
	class="studio-lang"
	class:studio-lang--chrome={chrome}
	role="group"
	aria-label={copy.chrome.langAria}
>
	{#if chrome}
		<svg
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.6"
			aria-hidden="true"
			><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path
				d="M3 12h18"
			/></svg
		>
	{/if}
	<span class="studio-lang__label">{copy.chrome.lang}</span>
	<button
		type="button"
		class={chrome
			? 'studio-lang__option'
			: studioLang.current === 'en'
				? 'chip-btn-active'
				: 'chip-btn'}
		aria-pressed={studioLang.current === 'en'}
		onclick={() => setLang('en')}
	>
		EN
	</button>
	<button
		type="button"
		class={chrome
			? 'studio-lang__option'
			: studioLang.current === 'pt'
				? 'chip-btn-active'
				: 'chip-btn'}
		aria-pressed={studioLang.current === 'pt'}
		onclick={() => setLang('pt')}
	>
		PT
	</button>
</div>

<style>
	.studio-lang {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 2.75rem;
	}

	.studio-lang--chrome {
		gap: 0.125rem;
		padding-inline: 0.35rem;
		border-radius: var(--md-sys-shape-corner-full);
		background: var(--studio-tool-fill, var(--surface));
	}

	.studio-lang--chrome svg {
		flex: none;
		margin-inline: 0.2rem;
	}
	.studio-lang__option {
		min-width: 2rem;
		min-height: 44px;
		background: transparent;
		border: 0;
		border-radius: var(--md-sys-shape-corner-full);
		padding: 0 0.25rem;
		color: inherit;
		font: 600 0.8rem/1.25 var(--intro-studio-sans);
	}
	.studio-lang__option[aria-pressed='true'] {
		background: var(--studio-tool-selected, var(--accent-soft));
	}
	.studio-lang__option:hover {
		background: var(--studio-tool-hover, var(--canvas-muted));
	}

	.studio-lang__label {
		display: none;
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--ink-muted);
	}

	@media (min-width: 640px) {
		.studio-lang__label {
			display: inline;
		}
	}
</style>
