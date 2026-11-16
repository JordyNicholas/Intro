import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Stepper from './Stepper.svelte';
import { emptyWizardDraft } from '$lib/job/wizard-draft';
import { stepPosition, visibleSteps } from '$lib/job/wizard-state';

const none = visibleSteps(emptyWizardDraft());
const letter = visibleSteps({ ...emptyWizardDraft(), outputs: ['letter'] });

describe('M3 Stepper', () => {
	it('marks the current step and completed ones', async () => {
		const position = stepPosition(letter, 'outputs');
		const screen = await render(Stepper, {
			current: 'outputs',
			label: 'Steps',
			steps: [
				{ id: 'job' as const, label: 'Job' },
				{ id: 'outputs' as const, label: 'Outputs' },
				{ id: 'details' as const, label: 'Details' }
			],
			position,
			caption: 'Step 2 of 3'
		});
		const list = screen.getByRole('list', { name: 'Steps' });
		await expect.element(list).toBeVisible();
		const items = screen.container.querySelectorAll('.m3-stepper__item');
		expect(items[0]?.classList.contains('m3-state-layer')).toBe(false);
		expect(items[0]?.getAttribute('data-done')).toBe('true');
		expect(items[1]?.getAttribute('aria-current')).toBe('step');
		expect(items[2]?.getAttribute('data-active')).toBe('false');
		expect(screen.container.querySelector('[data-stepper-caption]')?.textContent).toBe(
			'Step 2 of 3'
		);
	});

	it('omits the total while the choice is unknown', async () => {
		const position = stepPosition(none, 'outputs');
		const screen = await render(Stepper, {
			current: 'outputs',
			label: 'Steps',
			steps: [
				{ id: 'job' as const, label: 'Job' },
				{ id: 'outputs' as const, label: 'Outputs' }
			],
			position,
			caption: 'Step 2'
		});
		expect(screen.container.querySelectorAll('.m3-stepper__item')).toHaveLength(2);
		expect(screen.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2');
		expect(screen.container.querySelector('[data-stepper-pending]')).toBeNull();
		expect(screen.container.querySelector('[aria-current="step"]')?.textContent).toContain(
			'Outputs'
		);
	});

	it('keeps Step N without a total and hints that more steps follow', async () => {
		const position = stepPosition(none, 'outputs');
		const screen = await render(Stepper, {
			current: 'outputs',
			label: 'Steps',
			steps: [
				{ id: 'job' as const, label: 'Job' },
				{ id: 'outputs' as const, label: 'Outputs' }
			],
			position,
			caption: 'Step 2',
			pendingHint: 'More steps after you choose'
		});
		expect(screen.container.querySelectorAll('.m3-stepper__item')).toHaveLength(2);
		expect(screen.container.querySelector('[data-stepper-caption]')?.textContent).toBe('Step 2');
		expect(screen.container.querySelector('[data-stepper-pending]')?.textContent).toBe(
			'More steps after you choose'
		);
		expect(
			screen.getByRole('list', { name: 'Steps' }).element().getAttribute('aria-describedby')
		).toBe('wizard-stepper-pending');
	});
});
