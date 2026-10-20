<script lang="ts">
	import appCss from '../../app.css?raw';
	import './forced-hover.css';
	import HarnessSpecimen from './HarnessSpecimen.svelte';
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
</script>

<div class="harness-grid">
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
		gap: 2.5rem;
	}

	.harness-section__title {
		margin: 0 0 0.25rem;
		font-size: 1.25rem;
	}

	.harness-section__meta {
		margin: 0 0 1rem;
		font-size: 0.8rem;
		color: var(--ink-muted);
	}

	.harness-section__cells {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
		gap: 1rem;
	}

	.harness-cell {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		min-height: 8rem;
		padding: 0.85rem;
		border: 1px solid var(--rule);
		background: var(--canvas);
		color: var(--ink);
	}

	.harness-cell--span {
		grid-column: 1 / -1;
	}

	.harness-cell[hidden] {
		display: none;
	}

	.harness-cell__caption {
		display: flex;
		justify-content: space-between;
		margin: 0;
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-muted);
	}

	.harness-cell__body {
		position: relative;
		min-height: 4rem;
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
