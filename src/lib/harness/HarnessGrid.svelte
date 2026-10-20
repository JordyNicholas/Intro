<script lang="ts">
	import appCss from '../../app.css?raw';
	import './forced-hover.css';
	import './grid.css';
	import HarnessSpecimen from './HarnessSpecimen.svelte';
	import { harnessThemeStyle } from './theme-tokens';
	import {
		HARNESS_COMPONENTS,
		HARNESS_THEMES,
		harnessCellSpansRow,
		harnessCells,
		type HarnessTheme
	} from './matrix';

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
						data-theme={cell.theme === 'dark' ? 'dark' : 'light'}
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
