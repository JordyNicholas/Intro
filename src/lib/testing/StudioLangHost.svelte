<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import type { ApplicationLang } from '$lib/domain/application';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';

	let { children }: { children: Snippet } = $props();

	let lang = $state<ApplicationLang>('en');
	const ctx: StudioLangContext = {
		get current() {
			return lang;
		},
		set current(value) {
			lang = value;
		}
	};
	setContext(STUDIO_LANG_CONTEXT, ctx);
</script>

{@render children()}
