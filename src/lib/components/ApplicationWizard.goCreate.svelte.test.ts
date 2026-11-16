import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import WizardCreateHeadingHost from '$lib/testing/WizardCreateHeadingHost.svelte';

vi.mock('$lib/job/wizard-state', async (importOriginal) => {
	const actual = await importOriginal<typeof import('$lib/job/wizard-state')>();
	return {
		...actual,
		gates: () => [{ code: 'no_output_selected', output: 'all', blocking: true }]
	};
});

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('ApplicationWizard goCreate heading fallback', () => {
	it('clicks Create on Details and focuses the step heading when the outputs group is absent', async () => {
		const screen = await render(WizardCreateHeadingHost);
		expect(document.getElementById('wizard-field-outputs')).toBeNull();
		expect(document.getElementById('wizard-step-heading')).toBeInstanceOf(HTMLElement);
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.click(screen.getByRole('button', { name: 'Create application' }));
		await expect.poll(() => document.activeElement?.id).toBe('wizard-step-heading');
		expect(screen.container.querySelector('[data-created]')?.getAttribute('data-created')).toBe(
			'no'
		);
		await expectAxeClean(screen.container, 'wizard-create-heading-fallback');
	});
});
