<script lang="ts">
	import type { ApplicationLang } from '$lib/domain/application';
	import StudioLangHost from './StudioLangHost.svelte';
	import LangProbe from './LangProbe.svelte';

	let lang = $state<ApplicationLang>('en');
</script>

<button type="button" onclick={() => (lang = 'pt')}>to-pt</button>
<StudioLangHost {lang}>
	<LangProbe />
</StudioLangHost>
