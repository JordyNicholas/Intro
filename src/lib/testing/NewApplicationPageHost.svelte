<script lang="ts">
	import { setContext } from 'svelte';
	import {
		AI_CONNECTION_CONTEXT,
		type AiConnectionContext,
		loadConnection
	} from '$lib/ai/connection-store';
	import StudioLangHost from './StudioLangHost.svelte';
	import Page from '../../routes/app/applications/new/+page.svelte';
	const ai: AiConnectionContext = {
		get current() {
			return loadConnection();
		}
	};
	setContext(AI_CONNECTION_CONTEXT, ai);
</script>

<StudioLangHost>
	<Page />
</StudioLangHost>
