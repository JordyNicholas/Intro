import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import HarnessGrid from './HarnessGrid.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import { HARNESS_DATA_ATTRS, harnessCells } from './matrix';

describe('HarnessGrid', () => {
	it('renders every matrix cell with stable data-attributes', async () => {
		const screen = await render(HarnessGrid, {}, { wrapper: StudioLangHost });
		const cells = harnessCells();
		const nodes = screen.container.querySelectorAll(`[${HARNESS_DATA_ATTRS.cell}]`);
		expect(nodes).toHaveLength(cells.length);

		for (const cell of cells) {
			const node = screen.container.querySelector(`[${HARNESS_DATA_ATTRS.cell}="${cell.id}"]`);
			expect(node, cell.id).toBeTruthy();
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.component)).toBe(cell.component);
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.state)).toBe(cell.state);
			expect(node?.getAttribute(HARNESS_DATA_ATTRS.theme)).toBe(cell.theme);
		}
	});
});
