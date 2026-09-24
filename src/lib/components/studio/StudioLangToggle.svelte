<script lang="ts">
	import { getContext } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const copy = $derived(studioCopy(studioLang.current));

	function setLang(next: ApplicationLang) {
		if (next === studioLang.current) return;
		studioLang.current = next;
	}
</script>

<div class="studio-lang" role="group" aria-label={copy.chrome.langAria}>
	<span class="studio-lang__label">{copy.chrome.lang}</span>
	<button
		type="button"
		class={studioLang.current === 'en' ? 'chip-btn-active' : 'chip-btn'}
		aria-pressed={studioLang.current === 'en'}
		onclick={() => setLang('en')}
	>
		EN
	</button>
	<button
		type="button"
		class={studioLang.current === 'pt' ? 'chip-btn-active' : 'chip-btn'}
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
