import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import LetterEditor from './LetterEditor.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { AXE_TAILOR_NARROW_VIEWPORT } from '$lib/testing/axe-routes';
import { studioCopy } from '$lib/ux/studio-copy';
import { tailorReviseCopy } from '$lib/ui/tailor-revise-view';

describe('LetterEditor', () => {
	it('puts the bilingual draft name on the TipTap contenteditable', async () => {
		const en = studioCopy('en').desk.cvDraft;
		const screen = await render(LetterEditor, {
			html: '<p>Jane Doe platform draft.</p>',
			ariaLabel: en
		});
		await expect
			.poll(() => screen.container.querySelector('.letter-editor')?.getAttribute('aria-label'))
			.toBe(en);
		await expect.element(screen.getByRole('textbox', { name: en })).toBeVisible();

		const pt = studioCopy('pt').desk.letterDraft;
		screen.unmount();
		const ptScreen = await render(LetterEditor, {
			html: '',
			ariaLabel: pt
		});
		await expect
			.poll(() => ptScreen.container.querySelector('.letter-editor')?.getAttribute('aria-label'))
			.toBe(pt);
		await expect.element(ptScreen.getByRole('textbox', { name: pt })).toBeVisible();
	});

	it('does not apply a rewrite after the selection moves to another passage', async () => {
		const original = 'I built tooling for reliable deployments.';
		const other = 'I documented recovery procedures for the support team.';
		let fulfill!: (text: string) => void;
		const onReviseSelection = vi.fn(() => new Promise<string>((resolve) => (fulfill = resolve)));
		const onChange = vi.fn();
		const name = studioCopy('en').desk.letterDraft;
		const screen = await render(LetterEditor, {
			html: `<p>${original}</p><p>${other}</p>`,
			ariaLabel: name,
			reviseEnabled: true,
			onReviseSelection,
			onChange
		});
		const draft = screen.getByRole('textbox', { name });
		await draft.click();
		await userEvent.keyboard('{Control>}{Home}{/Control}{Shift>}{End}{/Shift}');
		await expect
			.element(screen.getByRole('textbox', { name: tailorReviseCopy('en').selectionLabel }))
			.toHaveValue(original);
		// Activate without moving focus away from the editor selection.
		(screen.getByRole('button', { name: 'Rewrite', exact: true }).element() as HTMLElement).click();
		await expect.poll(() => onReviseSelection.mock.calls.length).toBe(1);

		await userEvent.keyboard('{Control>}{End}{/Control}{Shift>}{Home}{/Shift}');
		await expect
			.element(screen.getByRole('textbox', { name: tailorReviseCopy('en').selectionLabel }))
			.toHaveValue(other);
		fulfill('I built deployment tooling.');
		await expect.element(draft).not.toHaveTextContent('I built deployment tooling.');
		await expect.element(draft).toHaveTextContent(original);
		await expect.element(draft).toHaveTextContent(other);
		await expect
			.element(screen.getByText('The draft or selection changed. Rewrite the passage again.'))
			.toBeVisible();
		expect(onChange).not.toHaveBeenCalled();
	});

	it('has no aria-input-field-name violation when named', async () => {
		const name = studioCopy('en').desk.letterDraft;
		const screen = await render(LetterEditor, {
			html: '<p>Dear Acme Cloud hiring team,</p>',
			ariaLabel: name
		});
		await expect.element(screen.getByRole('textbox', { name })).toBeVisible();
		const results = await axe.run(screen.container);
		const { failing } = partitionAxeViolations(results.violations, [], {
			routeId: 'LetterEditor'
		});
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
		expect(results.violations.some((row) => row.id === 'aria-input-field-name')).toBe(false);
	});

	it('exposes the bilingual rewrite Field and stays axe-clean at 414px', async () => {
		const en = tailorReviseCopy('en');
		const screen = await render(LetterEditor, {
			html: '<p>Jane Doe platform draft for Acme Cloud.</p>',
			ariaLabel: studioCopy('en').desk.letterDraft,
			lang: 'en',
			reviseEnabled: true,
			onReviseSelection: vi.fn()
		});
		const field = screen.getByRole('textbox', { name: en.selectionLabel });
		await expect.element(field).toBeVisible();
		expect(field.element().hasAttribute('disabled')).toBe(false);
		expect(field.element().hasAttribute('readonly')).toBe(true);
		await field.click();
		await expect.element(field).toHaveFocus();
		await expect.element(screen.getByText(en.selectionHint)).toBeVisible();
		screen.unmount();

		const pt = tailorReviseCopy('pt');
		await page.viewport(AXE_TAILOR_NARROW_VIEWPORT.width, AXE_TAILOR_NARROW_VIEWPORT.height);
		const ptScreen = await render(LetterEditor, {
			html: '<p>Jane Doe na plataforma da Acme Cloud.</p>',
			ariaLabel: studioCopy('pt').desk.letterDraft,
			lang: 'pt',
			reviseFieldId: 'revise-selection-letter',
			reviseEnabled: true,
			onReviseSelection: vi.fn()
		});
		await expect.element(ptScreen.getByRole('textbox', { name: pt.selectionLabel })).toBeVisible();
		await expect.element(ptScreen.getByText(pt.selectionHint)).toBeVisible();
		const results = await axe.run(ptScreen.container);
		const { failing } = partitionAxeViolations(results.violations, [], {
			routeId: 'LetterEditor-414'
		});
		expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
		expect(failing).toEqual([]);
		await page.viewport(1280, 800);
	});
});
