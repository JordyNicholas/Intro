<script lang="ts">
	import { onMount } from 'svelte';
	import appCss from '../../app.css?raw';
	import './forced-hover.css';
	import HarnessSpecimen from './HarnessSpecimen.svelte';
	import {
		HARNESS_BODY_MIN_HEIGHT_PX,
		HARNESS_CAPTION_LINE_PX,
		HARNESS_CAPTION_SIZE_PX,
		HARNESS_CELL_GAP_PX,
		HARNESS_CELL_INNER_GAP_PX,
		HARNESS_CELL_MIN_HEIGHT_PX,
		HARNESS_CELL_PADDING_PX,
		HARNESS_CELL_WIDTH_PX,
		HARNESS_META_LINE_PX,
		HARNESS_META_SIZE_PX,
		HARNESS_SECTION_GAP_PX,
		HARNESS_TITLE_LINE_PX,
		HARNESS_TITLE_SIZE_PX,
		snapHarnessCellRects
	} from './layout';
	import {
		HARNESS_COMPONENTS,
		HARNESS_THEMES,
		harnessCellSpansRow,
		harnessCells,
		type HarnessTheme
	} from './matrix';
	import { harnessThemeStyle } from './theme-tokens';

	let { themes = HARNESS_THEMES }: { themes?: readonly HarnessTheme[] } = $props();

	const cells = harnessCells();
	const visible = $derived(new Set(themes));
	let snapped = $state(false);
	let snapCorrections = $state(0);

	const gridVars = [
		`--harness-section-gap:${HARNESS_SECTION_GAP_PX}px`,
		`--harness-cell-width:${HARNESS_CELL_WIDTH_PX}px`,
		`--harness-cell-gap:${HARNESS_CELL_GAP_PX}px`,
		`--harness-cell-padding:${HARNESS_CELL_PADDING_PX}px`,
		`--harness-cell-inner-gap:${HARNESS_CELL_INNER_GAP_PX}px`,
		`--harness-cell-min-height:${HARNESS_CELL_MIN_HEIGHT_PX}px`,
		`--harness-title-size:${HARNESS_TITLE_SIZE_PX}px`,
		`--harness-title-line:${HARNESS_TITLE_LINE_PX}px`,
		`--harness-meta-size:${HARNESS_META_SIZE_PX}px`,
		`--harness-meta-line:${HARNESS_META_LINE_PX}px`,
		`--harness-caption-size:${HARNESS_CAPTION_SIZE_PX}px`,
		`--harness-caption-line:${HARNESS_CAPTION_LINE_PX}px`,
		`--harness-body-min-height:${HARNESS_BODY_MIN_HEIGHT_PX}px`
	].join(';');

	onMount(() => {
		void document.fonts.ready.then(() => {
			snapCorrections = snapHarnessCellRects(document);
			snapped = true;
		});
	});
</script>

<svelte:head>
	<!-- Svelte/lightningcss strips CSS round(); keep it unprocessed. -->
	{@html '<style data-harness-integer-height>.harness-section__cells{align-items:start}.harness-cell{height:calc-size(auto,round(nearest,size,1px))}</style>'}
</svelte:head>

<div
	class="harness-grid"
	style={gridVars}
	data-harness-snapped={snapped ? '1' : '0'}
	data-harness-snap-corrections={snapCorrections}
>
	{#each HARNESS_COMPONENTS as spec (spec.id)}
		<section class="harness-section" aria-labelledby="harness-{spec.id}">
			<h2 id="harness-{spec.id}" class="harness-section__title">{spec.label}</h2>
			<p class="harness-section__meta">
				<code>{spec.file}</code>
				· {spec.states.join(', ')}
			</p>
			<div class="harness-section__cells">
				{#each cells.filter((cell) => cell.component === spec.id) as cell (cell.id)}
					<div
						class="harness-cell"
						class:harness-cell--span={harnessCellSpansRow(cell)}
						class:paper-sheet={cell.theme === 'paper-sheet'}
						hidden={!visible.has(cell.theme)}
						style={harnessThemeStyle(appCss, cell.theme)}
						id="harness-{cell.id}"
						data-harness-cell={cell.id}
						data-harness-component={cell.component}
						data-harness-state={cell.state}
						data-harness-theme={cell.theme}
						data-harness-span={harnessCellSpansRow(cell) ? 'row' : undefined}
					>
						<p class="harness-cell__caption">
							<span>{cell.state}</span>
							<span>{cell.theme}</span>
						</p>
						<div class="harness-cell__body">
							<HarnessSpecimen component={cell.component} state={cell.state} />
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/each}
</div>

<style>
	.harness-grid {
		display: flex;
		flex-direction: column;
		gap: var(--harness-section-gap);
	}

	.harness-section__title {
		margin: 0 0 4px;
		font-size: var(--harness-title-size);
		line-height: var(--harness-title-line);
	}

	.harness-section__meta {
		margin: 0 0 16px;
		font-size: var(--harness-meta-size);
		line-height: var(--harness-meta-line);
		color: var(--ink-muted);
	}

	.harness-section__cells {
		display: grid;
		grid-template-columns: repeat(auto-fill, var(--harness-cell-width));
		gap: var(--harness-cell-gap);
	}

	.harness-cell {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		width: var(--harness-cell-width);
		gap: var(--harness-cell-inner-gap);
		min-height: var(--harness-cell-min-height);
		padding: var(--harness-cell-padding);
		border: 1px solid var(--rule);
		background: var(--canvas);
		color: var(--ink);
	}

	.harness-cell--span {
		grid-column: 1 / -1;
		width: auto;
	}

	.harness-cell[hidden] {
		display: none;
	}

	.harness-cell__caption {
		display: flex;
		justify-content: space-between;
		margin: 0;
		font-size: var(--harness-caption-size);
		line-height: var(--harness-caption-line);
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-muted);
	}

	.harness-cell__body {
		position: relative;
		min-height: var(--harness-body-min-height);
		flex: 1;
	}

	.harness-cell[data-harness-component='sample-cv-dialog'][data-harness-state='default'] {
		isolation: isolate;
		min-height: 0;
		overflow: visible;
	}

	.harness-cell[data-harness-component='sample-cv-dialog'] :global(.sample-cv-dialog) {
		position: relative !important;
		inset: auto !important;
		z-index: 1 !important;
		width: 100%;
		height: auto;
		min-height: 0;
		overflow: visible;
	}

	.harness-cell[data-harness-component='sample-cv-dialog'] :global(.sample-cv-dialog__backdrop) {
		position: absolute !important;
		inset: 0;
	}

	.harness-cell[data-harness-component='notice-region'] :global(.notice-region) {
		position: static;
		top: auto;
		right: auto;
		width: 100%;
	}

	.harness-cell[data-harness-state='focus'] :global(.btn-primary:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.btn-outline:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.btn-secondary:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.chip-btn:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.theme-toggle:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.field-input:not(:disabled)),
	.harness-cell[data-harness-state='focus'] :global(.studio-nav__link),
	.harness-cell[data-harness-state='focus'] :global(.studio-lang button) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.harness-cell[data-harness-state='focus'] :global(.btn-primary:not(:disabled)::after),
	.harness-cell[data-harness-state='focus'] :global(.btn-outline:not(:disabled)::after),
	.harness-cell[data-harness-state='focus'] :global(.btn-secondary:not(:disabled)::after),
	.harness-cell[data-harness-state='focus'] :global(.chip-btn:not(:disabled)::after),
	.harness-cell[data-harness-state='focus'] :global(.theme-toggle:not(:disabled)::after) {
		opacity: 0.1;
	}
</style>
