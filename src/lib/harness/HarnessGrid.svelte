<script lang="ts">
	import HarnessSpecimen from './HarnessSpecimen.svelte';
	import { HARNESS_COMPONENTS, HARNESS_THEMES, harnessCells, type HarnessTheme } from './matrix';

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
						class:paper-sheet={cell.theme === 'paper-sheet'}
						hidden={!visible.has(cell.theme)}
						data-harness-cell={cell.id}
						data-harness-component={cell.component}
						data-harness-state={cell.state}
						data-harness-theme={cell.theme}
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

	.harness-cell[hidden] {
		display: none;
	}

	.harness-cell[data-harness-theme='dark'] {
		--canvas: #12161c;
		--canvas-muted: #1a2028;
		--surface: #1c232c;
		--ink: #e8e4dc;
		--ink-muted: #9aa3b0;
		--accent: #7eb0cc;
		--accent-soft: #2a4558;
		--rule: #3a424e;
		--danger: #d07070;
		--caution: #d2b48c;
		--on-accent: #12161c;
		--danger-wash: #352e36;
		--caution-wash: #393a3b;
		--ok-wash: #2a3742;
		--backdrop: #e8e4dc73;
		color-scheme: dark;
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

	.harness-cell[data-harness-component='sample-cv-dialog'] {
		min-height: 22rem;
		overflow: auto;
	}

	.harness-cell[data-harness-component='sample-cv-dialog'] :global(.sample-cv-dialog) {
		position: absolute;
		inset: 0;
		z-index: 1;
		padding: 0.5rem;
		overflow: auto;
	}

	.harness-cell[data-harness-component='sample-cv-dialog'] :global(.sample-cv-dialog__backdrop) {
		position: absolute;
	}

	.harness-cell[data-harness-component='notice-region'] :global(.notice-region) {
		position: static;
		top: auto;
		right: auto;
		width: 100%;
	}

	/* Force hover / focus layers for the static grid — same opacities as src/app.css. */
	.harness-cell[data-harness-state='hover'] :global(.btn-primary:not(:disabled)::after),
	.harness-cell[data-harness-state='hover'] :global(.btn-outline:not(:disabled)::after),
	.harness-cell[data-harness-state='hover'] :global(.btn-secondary:not(:disabled)::after),
	.harness-cell[data-harness-state='hover'] :global(.chip-btn:not(:disabled)::after),
	.harness-cell[data-harness-state='hover'] :global(.chip-btn-active:not(:disabled)::after),
	.harness-cell[data-harness-state='hover'] :global(.theme-toggle:not(:disabled)::after) {
		opacity: 0.08;
	}

	.harness-cell[data-harness-state='hover'] :global(.theme-toggle) {
		color: var(--ink);
		border-color: var(--accent);
	}

	.harness-cell[data-harness-state='hover'] :global(.studio-nav__link) {
		color: var(--ink);
	}

	.harness-cell[data-harness-state='hover'] :global(.template-preview--interactive) {
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent-soft);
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
