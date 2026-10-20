import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import BusyBar from './BusyBar.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { studioCopy } from '$lib/ux/studio-copy';

describe('BusyBar', () => {
	it('names the progressbar from the bilingual generating copy', async () => {
		const en = studioCopy('en').desk.generatingCv;
		const screen = await render(BusyBar, { label: en });
		const bar = screen.getByRole('progressbar', { name: en });
		await expect.element(bar).toBeVisible();
		expect(bar.element().getAttribute('aria-valuetext')).toBe(en);

		const pt = studioCopy('pt').desk.generatingCv;
		screen.unmount();
		const ptScreen = await render(BusyBar, { label: pt });
		await expect.element(ptScreen.getByRole('progressbar', { name: pt })).toBeVisible();
		expect(ptScreen.container.querySelector('.busy-bar')?.getAttribute('aria-label')).toBe(pt);
	});

	it('has no serious/critical axe violations when named', async () => {
		const label = studioCopy('en').desk.generating;
		const screen = await render(BusyBar, { label });
		const results = await axe.run(screen.container);
		const { failing } = partitionAxeViolations(results.violations, [], { routeId: 'BusyBar' });
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
		expect(results.violations.some((row) => row.id === 'aria-progressbar-name')).toBe(false);
	});
});
