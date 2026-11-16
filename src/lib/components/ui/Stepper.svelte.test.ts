import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Stepper from './Stepper.svelte';

const steps = [
	{ id: 'job' as const, label: 'Job' },
	{ id: 'company' as const, label: 'Company' },
	{ id: 'outputs' as const, label: 'Outputs' }
];

describe('M3 Stepper', () => {
	it('marks the current step and completed ones', async () => {
		const screen = await render(Stepper, {
			current: 'company',
			label: 'Steps',
			steps
		});
		const list = screen.getByRole('list', { name: 'Steps' });
		await expect.element(list).toBeVisible();
		const items = screen.container.querySelectorAll('.m3-stepper__item');
		expect(items[0]?.classList.contains('m3-state-layer')).toBe(false);
		expect(items[0]?.getAttribute('data-done')).toBe('true');
		expect(items[1]?.getAttribute('aria-current')).toBe('step');
		expect(items[2]?.getAttribute('data-active')).toBe('false');
	});
});
