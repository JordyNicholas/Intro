<script lang="ts">
	import { onMount } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { loadStudioLang, saveStudioLang } from '$lib/ux/studio-lang';

	let lang = $state<ApplicationLang>('en');

	onMount(() => {
		lang = loadStudioLang();
	});

	function setLang(next: ApplicationLang) {
		if (next === lang) return;
		lang = next;
		saveStudioLang(next);
	}
</script>

<div class="studio-lang" role="group" aria-label="Studio language">
	<span class="studio-lang__label">Lang</span>
	<button
		type="button"
		class={lang === 'en' ? 'chip-btn-active' : 'chip-btn'}
		aria-pressed={lang === 'en'}
		onclick={() => setLang('en')}
	>
		EN
	</button>
	<button
		type="button"
		class={lang === 'pt' ? 'chip-btn-active' : 'chip-btn'}
		aria-pressed={lang === 'pt'}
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
