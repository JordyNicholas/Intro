<script lang="ts">
	import { getContext } from 'svelte';
	import { STUDIO_LANG_CONTEXT, type StudioLangContext } from '$lib/ux/studio-lang';
	import { studioCopy } from '$lib/ux/studio-copy';

	const studioLang = getContext<StudioLangContext>(STUDIO_LANG_CONTEXT);
	const next = $derived(studioCopy(studioLang.current).next);
</script>

<p data-testid="studio-next">{next}</p>
