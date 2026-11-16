<script lang="ts">
	import type { ConnectionTestSummary } from '$lib/domain/ai-connection';
	import type { ApplicationLang } from '$lib/domain/application';
	import { connectionErrorSurface } from '$lib/ux/error-surface';
	import { studioCopy } from '$lib/ux/studio-copy';
	import ErrorCard from './ErrorCard.svelte';

	let {
		lang = 'en',
		code = 'unreachable',
		message = 'Could not reach the Intro test endpoint.',
		summary,
		detail = '/opt/cursor/agent/bin/agent-linux-x64',
		onRetry
	}: {
		lang?: ApplicationLang;
		code?: string;
		message?: string;
		summary?: ConnectionTestSummary;
		detail?: string;
		onRetry?: () => void;
	} = $props();

	const copy = $derived(studioCopy(lang));
	const surface = $derived(connectionErrorSurface({ code, message, summary, detail }, lang));
</script>

<ErrorCard
	id="ai-test-error"
	title={surface.title}
	summary={surface.summary}
	steps={surface.steps}
	details={surface.details}
	nextStepsLabel={copy.errorSurface.nextSteps}
	retryLabel={copy.setup.retest}
	showDetailsLabel={copy.errorSurface.showDetails}
	hideDetailsLabel={copy.errorSurface.hideDetails}
	copyDetailsLabel={copy.errorSurface.copyDetails}
	copiedLabel={copy.errorSurface.copied}
	{onRetry}
/>
