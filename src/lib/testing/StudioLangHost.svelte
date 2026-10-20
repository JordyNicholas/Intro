<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';

	let { children, lang: initial = 'en' }: { children: Snippet; lang?: ApplicationLang } = $props();

	let override = $state<ApplicationLang | undefined>(undefined);
	const lang = $derived(override ?? initial);

	const ctx: StudioLangContext = {
		get current() {
			return lang;
		},
		set current(value) {
			override = value;
		}
	};
	setContext(STUDIO_LANG_CONTEXT, ctx);
</script>

{@render children()}
