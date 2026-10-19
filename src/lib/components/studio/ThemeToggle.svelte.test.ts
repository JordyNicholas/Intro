import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import ThemeToggle from './ThemeToggle.svelte';
import StudioLangHost from '$lib/testing/StudioLangHost.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';

describe('ThemeToggle', () => {
	it('renders, cycles on Enter, and has no serious/critical axe violations', async () => {
		const screen = await render(ThemeToggle, {}, { wrapper: StudioLangHost });
		const toggle = screen.getByRole('button', { name: /Theme:/i });
		await expect.element(toggle).toBeVisible();

		await userEvent.tab();
		await expect.element(toggle).toHaveFocus();

		const before = toggle.element().getAttribute('aria-label');
		expect(before).toMatch(/Theme:/);

		await userEvent.keyboard('{Enter}');
		await expect.poll(() => toggle.element().getAttribute('aria-label')).not.toBe(before);

		const results = await axe.run(screen.container);
		const { failing } = partitionAxeViolations(results.violations, [], {
			routeId: 'ThemeToggle'
		});
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
	});
});
