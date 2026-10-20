<script lang="ts">
	import HarnessGrid from '$lib/harness/HarnessGrid.svelte';
	import {
		HARNESS_PAGE_PAD_X_PX,
		HARNESS_PAGE_PAD_Y_PX,
		HARNESS_PAGE_WIDTH_PX
	} from '$lib/harness/layout';
	import { HARNESS_THEMES, harnessCells, type HarnessTheme } from '$lib/harness/matrix';

	let visible = $state<Record<HarnessTheme, boolean>>({
		light: true,
		dark: true,
		'paper-sheet': true
	});

	const themes = $derived(HARNESS_THEMES.filter((theme) => visible[theme]));
	const total = harnessCells().length;
</script>

<svelte:head>
	<title>Visual harness · Intro (dev)</title>
</svelte:head>

<div
	class="harness-page"
	style="box-sizing:border-box;width:{HARNESS_PAGE_WIDTH_PX}px;max-width:100%;margin:0 auto;padding:{HARNESS_PAGE_PAD_Y_PX}px {HARNESS_PAGE_PAD_X_PX}px;"
>
	<p class="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Dev only · U-F0-7b</p>
	<h1 class="mt-2 font-display text-3xl font-semibold tracking-tight">Visual harness</h1>
	<p class="mt-2 max-w-2xl text-sm text-ink-muted">
		Real v1 components in every applicable state × light / dark / <code>.paper-sheet</code>. The
		theme chips below stay in memory — they do not write <code>intro-theme-v1</code>. Production and
		Tauri release return 404. {total} cells. See
		<code>docs/reference/visual-harness.md</code>.
	</p>

	<fieldset class="mt-6 border-0 p-0">
		<legend class="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">
			Show themes
		</legend>
		<div class="mt-2 flex flex-wrap gap-2">
			{#each HARNESS_THEMES as theme (theme)}
				<label class="inline-flex min-h-11 items-center gap-2 text-sm">
					<input type="checkbox" bind:checked={visible[theme]} />
					{theme}
				</label>
			{/each}
		</div>
	</fieldset>

	<div class="mt-8">
		<HarnessGrid {themes} />
	</div>
</div>

<style>
	.harness-page {
		font-size: 16px;
		line-height: 20px;
	}
	.harness-page :global(h1),
	.harness-page :global(p),
	.harness-page :global(fieldset),
	.harness-page :global(legend) {
		margin: 0;
	}
	.harness-page :global(.text-3xl) {
		font-size: 30px;
		line-height: 36px;
		height: 36px;
		overflow: hidden;
		margin-top: 8px;
	}
	.harness-page :global(.text-sm) {
		font-size: 14px;
		line-height: 20px;
	}
	.harness-page :global(.text-xs) {
		font-size: 12px;
		line-height: 16px;
	}
	.harness-page :global(.mt-2) {
		margin-top: 8px;
	}
	.harness-page :global(.mt-6) {
		margin-top: 24px;
	}
	.harness-page :global(.mt-8) {
		margin-top: 32px;
	}
	.harness-page :global(.min-h-11) {
		min-height: 44px;
	}
</style>
