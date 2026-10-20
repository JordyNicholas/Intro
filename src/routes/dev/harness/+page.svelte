<script lang="ts">
	import HarnessGrid from '$lib/harness/HarnessGrid.svelte';
	import '$lib/harness/page.css';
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

<div class="harness-page">
	<p class="harness-page__kicker">Dev only · U-F0-7b</p>
	<h1 class="harness-page__title">Visual harness</h1>
	<p class="harness-page__lead">
		Real v1 components in every applicable state × light / dark / <code>.paper-sheet</code>. The
		theme chips below stay in memory — they do not write <code>intro-theme-v1</code>. Production and
		Tauri release return 404. {total} cells. See
		<code>docs/reference/visual-harness.md</code>.
	</p>

	<fieldset class="harness-page__themes">
		<legend class="harness-page__legend">Show themes</legend>
		<div class="harness-page__theme-list">
			{#each HARNESS_THEMES as theme (theme)}
				<label class="harness-page__theme">
					<input type="checkbox" bind:checked={visible[theme]} />
					{theme}
				</label>
			{/each}
		</div>
	</fieldset>

	<div class="harness-page__grid">
		<HarnessGrid {themes} />
	</div>
</div>
