<script lang="ts">
	import '@fontsource-variable/roboto-flex/wght.css';
	import 'virtual:uno.css';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>U-F0-2 caminho B' — m3-svelte</title>
</svelte:head>

{@render children()}
