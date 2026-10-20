import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import Dialog from './Dialog.svelte';
import DialogHost from './DialogHost.svelte';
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

	it('Cancel does not confirm and returns focus to the opener', async () => {
		const onConfirm = vi.fn();
		const screen = await render(DialogHost, { onConfirm });
		const opener = screen.getByRole('button', { name: 'Open leave' });
		await userEvent.click(opener);
		const dialog = page.getByRole('dialog', { name: 'This application draft is not finished.' });
		await expect.element(dialog).toBeVisible();

		await userEvent.click(page.getByRole('button', { name: 'Cancel' }));
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onConfirm).not.toHaveBeenCalled();
		await expect.element(opener).toHaveFocus();
	});

	it('Escape does not confirm and returns focus to the opener', async () => {
		const onConfirm = vi.fn();
		const screen = await render(DialogHost, { onConfirm });
		const opener = screen.getByRole('button', { name: 'Open leave' });
		await userEvent.click(opener);
		const dialog = page.getByRole('dialog', { name: 'This application draft is not finished.' });
		await expect.element(dialog).toBeVisible();
		await expect
			.poll(() => document.activeElement?.closest('[role="dialog"]') ?? null)
			.not.toBeNull();

		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.querySelector('[role="dialog"]')).toBeNull();
		expect(onConfirm).not.toHaveBeenCalled();
		await expect.element(opener).toHaveFocus();
	});
});
