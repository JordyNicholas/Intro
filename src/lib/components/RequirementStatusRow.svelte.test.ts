import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import RequirementStatusRowHost from '$lib/testing/RequirementStatusRowHost.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { requirementStatusCopy } from '$lib/ui/requirement-row';

async function expectAxeClean(container: HTMLElement, routeId: string) {
	const results = await axe.run(container);
	const { failing } = partitionAxeViolations(results.violations, [], { routeId });
	expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
	expect(failing).toEqual([]);
}

describe('RequirementStatusRow', () => {
	it('states covered with icon, text, and a profile citation', async () => {
		const en = requirementStatusCopy('en');
		const screen = await render(RequirementStatusRowHost, {
			requirement: 'TypeScript',
			status: 'covered',
			citation: { quote: 'TypeScript', source: 'Skills' },
			lang: 'en'
		});
		const row = screen.container.querySelector('[data-requirement="TypeScript"]');
		expect(row?.tagName).toBe('LI');
		expect(row?.parentElement?.tagName).toBe('UL');
		expect(row?.getAttribute('data-requirement-status')).toBe('covered');
		expect(row?.textContent).toContain(en.covered);
		expect(row?.querySelector('.requirement-row__icon[aria-hidden="true"]')).not.toBeNull();
		expect(row?.querySelector('[data-fit-quote]')?.textContent).toBe('TypeScript');
		expect(row?.textContent).toContain('Skills');
		expect(row?.getAttribute('aria-label')).toBe(en.itemAria('TypeScript', en.covered));
		await expectAxeClean(screen.container, 'RequirementStatusRow-en');
		screen.unmount();
	});

	it('states gap in Portuguese with an icon, text, and keyboard action', async () => {
		const pt = requirementStatusCopy('pt');
		const gap = await render(RequirementStatusRowHost, {
			requirement: 'Kubernetes',
			status: 'gap',
			action: { href: '/app/profile', label: 'Editar perfil' },
			lang: 'pt'
		});
		const row = gap.container.querySelector('[data-requirement-status="gap"]');
		expect(row?.textContent).toContain(pt.gap);
		expect(row?.querySelector('.requirement-row__icon[aria-hidden="true"]')).not.toBeNull();
		expect(row?.querySelector('[data-fit-quote]')).toBeNull();
		await expect.element(gap.getByRole('link', { name: 'Editar perfil' })).toBeVisible();
		await expectAxeClean(gap.container, 'RequirementStatusRow-pt');
	});

	it('keeps the gap action keyboard reachable at 320px', async () => {
		await page.viewport(320, 568);
		const en = requirementStatusCopy('en');
		const screen = await render(RequirementStatusRowHost, {
			requirement: 'Kubernetes',
			status: 'gap',
			action: { href: '/app/profile', label: 'Edit profile' },
			lang: 'en'
		});
		const edit = screen.getByRole('link', { name: 'Edit profile' });
		await expect.element(edit).toBeVisible();
		expect(
			screen.container.querySelector('[data-requirement-status="gap"]')?.textContent
		).toContain(en.gap);
		await userEvent.tab();
		expect(document.activeElement).toBe(edit.element());
		await expectAxeClean(screen.container, 'RequirementStatusRow-320');
		await page.viewport(1280, 800);
	});
});
