import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import ButtonHost from './ButtonHost.svelte';

describe('M3 Button', () => {
	it('exposes a named filled control and fires click', async () => {
		const onclick = vi.fn();
		const screen = await render(ButtonHost, { onclick });
		const button = screen.getByRole('button', { name: 'Next' });
		await expect.element(button).toBeVisible();
		expect(button.element().className).toContain('btn-primary');
		expect(button.element().className).toContain('m3-btn');
		expect(button.element().className).toContain('rounded-full');
		await userEvent.click(button);
		expect(onclick).toHaveBeenCalledOnce();
	});
});
