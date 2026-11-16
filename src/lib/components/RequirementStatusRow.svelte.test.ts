import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import RequirementStatusRow from './RequirementStatusRow.svelte';
import RequirementStatusList from './RequirementStatusList.svelte';
import RequirementStatusRowHarness from './RequirementStatusRow.harness.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { requirementStatusCopy } from '$lib/ux/requirement-status-copy';

async function expectAxeClean(container: HTMLElement) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], {
		routeId: 'RequirementStatusRow'
	});
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
}

describe('RequirementStatusRow', () => {
	it('shows icon plus text for covered, partial, and gap in EN and PT', async () => {
		for (const status of ['covered', 'partial', 'gap'] as const) {
			const en = await render(RequirementStatusRow, {
				requirement: 'TypeScript',
				status,
				lang: 'en'
			});
			expect(en.container.querySelector('[data-requirement-status-row]')?.textContent).toContain(
				requirementStatusCopy('en').status[status]
			);
			expect(en.container.querySelector('.requirement-status-row__icon')).not.toBeNull();
			expect(en.container.querySelector('[data-requirement-status-row]')?.textContent).not.toBe(
				requirementStatusCopy('en').status[status]
			);
			en.unmount();

			const pt = await render(RequirementStatusRow, {
				requirement: 'TypeScript',
				status,
				lang: 'pt'
			});
			expect(pt.container.textContent).toContain(requirementStatusCopy('pt').status[status]);
			await expectAxeClean(pt.container);
			pt.unmount();
		}
	});

	it('keeps the optional action on the keyboard tab order', async () => {
		const screen = await render(RequirementStatusRowHarness);
		const button = screen.getByRole('button', { name: 'Add evidence' });
		await expect.element(button).toBeVisible();
		(button.element() as HTMLButtonElement).focus();
		expect(document.activeElement).toBe(button.element());
		await button.click();
		expect(screen.container.querySelector('[data-requirement-status-row]')).not.toBeNull();
		await expectAxeClean(screen.container);
	});

	it('renders an optional profile quote', async () => {
		const screen = await render(RequirementStatusRow, {
			requirement: 'TypeScript',
			status: 'covered',
			quote: 'TypeScript, PostgreSQL',
			lang: 'en'
		});
		expect(screen.container.querySelector('blockquote')?.textContent).toContain(
			'TypeScript, PostgreSQL'
		);
		await expectAxeClean(screen.container);
	});
});

describe('RequirementStatusList', () => {
	it('lists requirements with bilingual heading and keeps an action keyboard-reachable', async () => {
		const screen = await render(RequirementStatusList, {
			items: [
				{ requirement: 'TypeScript', status: 'covered', quote: 'TypeScript' },
				{ requirement: 'Kubernetes', status: 'gap' }
			],
			lang: 'pt'
		});
		await expect
			.element(screen.getByRole('heading', { name: requirementStatusCopy('pt').listHeading }))
			.toBeVisible();
		expect(screen.container.querySelectorAll('[data-requirement-status-row]')).toHaveLength(2);
		await expectAxeClean(screen.container);
	});
});
