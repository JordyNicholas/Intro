import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import HarnessGrid from './HarnessGrid.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import {
	formatAxeViolations,
	formatOrphanSelectors,
	partitionAxeViolations
} from '$lib/testing/axe';
import { HARNESS_AXE_EXCEPTIONS } from './axe-exceptions';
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
		expect(light?.getAttribute('style')).toContain('--canvas: var(--md-sys-color-surface)');
		expect(dark?.getAttribute('style')).toContain('--canvas: var(--md-sys-color-surface)');
		expect(dark?.getAttribute('data-theme')).toBe('dark');
		expect(light?.getAttribute('data-theme')).toBe('light');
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

		expect(
			screen.container
				.querySelector('[data-harness-cell="studio-nav--default--light"]')
				?.getAttribute('data-harness-span')
		).toBe('row');
		expect(
			screen.container
				.querySelector('[data-harness-cell="template-picker--default--light"]')
				?.getAttribute('data-harness-span')
		).toBe('row');
		expect(
			screen.container
				.querySelector('[data-harness-cell="sample-cv-dialog--default--light"]')
				?.classList.contains('harness-cell--span')
		).toBe(true);
		expect(
			screen.container
				.querySelector('[data-harness-cell="sample-cv-dialog--empty--light"]')
				?.getAttribute('data-harness-span')
		).toBeNull();

		document.documentElement.dataset.theme = 'light';
		document.documentElement.style.colorScheme = 'light';
		document.body.style.background = 'var(--canvas)';
		document.body.style.color = 'var(--ink)';

		const results = await axe.run(screen.container);
		const { failing, orphanSelectors } = partitionAxeViolations(
			results.violations,
			HARNESS_AXE_EXCEPTIONS,
			{ routeId: 'HarnessGrid' }
		);
		expect(formatOrphanSelectors(orphanSelectors), formatOrphanSelectors(orphanSelectors)).toBe('');
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
	});
});
