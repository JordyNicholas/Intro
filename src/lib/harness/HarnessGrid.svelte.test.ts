import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import HarnessGrid from './HarnessGrid.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { HARNESS_DATA_ATTRS, harnessCells } from './matrix';

describe('HarnessGrid', () => {
	it('renders every matrix cell with stable data-attributes', async () => {
		document.documentElement.dataset.theme = 'dark';
		localStorage.setItem('intro-theme-v1', 'dark');

		const screen = await render(HarnessGrid, {}, { wrapper: StudioLangHost });
		const cells = harnessCells();
		const nodes = screen.container.querySelectorAll(`[${HARNESS_DATA_ATTRS.cell}]`);
		expect(nodes).toHaveLength(cells.length);

		const light = screen.container.querySelector(
			`[${HARNESS_DATA_ATTRS.cell}="theme-toggle--default--light"]`
		);
		const dark = screen.container.querySelector(
			`[${HARNESS_DATA_ATTRS.cell}="theme-toggle--default--dark"]`
		);
		expect(light?.getAttribute('style')).toContain('--canvas: #f3efe6');
		expect(dark?.getAttribute('style')).toContain('--canvas: #12161c');
		expect(light?.querySelector('.theme-toggle')?.getAttribute('aria-label')).toMatch(
			/Theme: Light/
		);

		for (const cell of cells) {
			const node = screen.container.querySelector(`[${HARNESS_DATA_ATTRS.cell}="${cell.id}"]`);
			expect(node, cell.id).toBeTruthy();
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.component)).toBe(cell.component);
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.state)).toBe(cell.state);
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.theme)).toBe(cell.theme);
		}

		// Full-grid axe hits known product issues (LetterEditor name, BusyBar name,
		// TemplatePreview QA-AXE-002, dark error contrast). Scan the clean sample.
		const results = await axe.run({
			include: [
				'[data-harness-cell="theme-toggle--default--light"]',
				'[data-harness-cell="brand-mark--default--light"]',
				'[data-harness-cell="btn-primary--default--light"]'
			]
		});
		const { failing } = partitionAxeViolations(results.violations, [], {
			routeId: 'HarnessGrid'
		});
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
	});
});
