<script lang="ts">
	import '@fontsource-variable/roboto-flex/wght.css';
	import 'virtual:uno.css';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>U-F0-2 caminho A — Bits UI</title>
</svelte:head>

{@render children()}
