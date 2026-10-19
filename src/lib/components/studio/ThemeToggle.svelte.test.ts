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

	it('previewPreference is fixed and does not apply or persist theme', async () => {
		localStorage.setItem('intro-theme-v1', 'dark');
		document.documentElement.dataset.theme = 'dark';

		const screen = await render(
			ThemeToggle,
			{ previewPreference: 'light' },
			{ wrapper: StudioLangHost }
		);
		const toggle = screen.getByRole('button', { name: /Theme: Light/i });
		await expect.element(toggle).toBeVisible();

		await userEvent.click(toggle);

		expect(localStorage.getItem('intro-theme-v1')).toBe('dark');
		expect(document.documentElement.dataset.theme).toBe('dark');
		await expect.element(toggle).toHaveAccessibleName(/Theme: Light/);
	});
});
