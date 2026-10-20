import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import Dialog from './Dialog.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';

describe('M3 Dialog', () => {
	it('replaces a confirm with titled actions and stays axe-clean', async () => {
		const onConfirm = vi.fn();
		await render(Dialog, {
			open: true,
			title: 'This application draft is not finished.',
			description: 'Continue and leave this progress behind?',
			confirmLabel: 'Continue',
			cancelLabel: 'Cancel',
			onConfirm
		});

		const dialog = page.getByRole('dialog', { name: 'This application draft is not finished.' });
		await expect.element(dialog).toBeVisible();
		await expect.element(page.getByText('Continue and leave this progress behind?')).toBeVisible();

		const results = await axe.run(document.body);
		const { failing } = partitionAxeViolations(results.violations, [], { routeId: 'Dialog' });
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');

		await userEvent.click(page.getByRole('button', { name: 'Continue' }));
		expect(onConfirm).toHaveBeenCalledOnce();
	});
});
