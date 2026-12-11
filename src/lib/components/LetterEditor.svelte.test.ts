import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import LetterEditor from './LetterEditor.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { AXE_TAILOR_NARROW_VIEWPORT } from '$lib/testing/axe-routes';
import { studioCopy } from '$lib/ux/studio-copy';
import { tailorReviseCopy } from '$lib/ui/tailor-revise-view';

// These tests exercise how TipTap proposals follow a real DOM selection, not
// OS-dependent Home/End line movement or click-to-caret geometry.
const rewriteResult = (text: string) => ({ text, isCurrent: () => true });

function selectPassage(editor: HTMLElement, paragraph = 0) {
	const target = editor.querySelectorAll('p')[paragraph];
	if (!target) throw new Error('Expected an editable paragraph');
	editor.focus();
	const range = document.createRange();
	range.selectNodeContents(target);
	const selection = document.getSelection()!;
	selection.removeAllRanges();
	selection.addRange(range);
}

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
		let fulfill!: (response: ReturnType<typeof rewriteResult>) => void;
		const onReviseSelection = vi.fn(
			() => new Promise<ReturnType<typeof rewriteResult>>((resolve) => (fulfill = resolve))
		);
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
		selectPassage(draft.element() as HTMLElement);
		await expect
			.element(screen.getByRole('textbox', { name: tailorReviseCopy('en').selectionLabel }))
			.toHaveValue(original);
		// Activate without moving focus away from the editor selection.
		(screen.getByRole('button', { name: 'Clarify', exact: true }).element() as HTMLElement).click();
		await expect.poll(() => onReviseSelection.mock.calls.length).toBe(1);
		expect(onReviseSelection).toHaveBeenCalledWith(expect.objectContaining({ action: 'clarify' }));

		selectPassage(draft.element() as HTMLElement, 1);
		await expect
			.element(screen.getByRole('textbox', { name: tailorReviseCopy('en').selectionLabel }))
			.toHaveValue(other);
		fulfill(rewriteResult('I built deployment tooling.'));
		await expect.element(draft).not.toHaveTextContent('I built deployment tooling.');
		await expect.element(draft).toHaveTextContent(original);
		await expect.element(draft).toHaveTextContent(other);
		await expect
			.element(screen.getByText('The draft or selection changed. Rewrite the passage again.'))
			.toBeVisible();
		expect(onChange).not.toHaveBeenCalled();
	});

	it.each(['apply', 'dismiss', 'stale'] as const)(
		'previews a rewrite without saving and lets the user %s it',
		async (action) => {
			const original = 'I built tooling for reliable deployments.';
			const rewritten = 'I built reliable deployment tooling.';
			const name = studioCopy('en').desk.letterDraft;
			const copy = tailorReviseCopy('en');
			const onChange = vi.fn();
			const screen = await render(LetterEditor, {
				html: `<p><strong>${original}</strong></p><p>Adjacent passage remains intact.</p>`,
				ariaLabel: name,
				reviseEnabled: true,
				onReviseSelection: vi.fn().mockResolvedValue(rewriteResult(rewritten)),
				onChange
			});
			const draft = screen.getByRole('textbox', { name });
			selectPassage(draft.element() as HTMLElement);
			await expect
				.element(screen.getByRole('textbox', { name: copy.selectionLabel }))
				.toHaveValue(original);
			(
				screen.getByRole('button', { name: 'Clarify', exact: true }).element() as HTMLElement
			).click();
			await expect.element(screen.getByRole('heading', { name: 'Review rewrite' })).toBeVisible();
			await expect.element(draft).toHaveTextContent(original);
			await expect.element(draft).not.toHaveTextContent(rewritten);
			expect(onChange).not.toHaveBeenCalled();

			if (action === 'apply') {
				const results = await axe.run(screen.container);
				const { failing } = partitionAxeViolations(results.violations, [], {
					routeId: 'LetterEditor-review'
				});
				expect(formatAxeViolations(failing), formatAxeViolations(failing)).toBe('');
				await screen.getByRole('button', { name: 'Apply rewrite' }).click();
				await expect.element(draft).toHaveTextContent(rewritten);
				expect(onChange).toHaveBeenCalledExactlyOnceWith(
					`<p><strong>${rewritten}</strong></p><p>Adjacent passage remains intact.</p>`
				);
				await userEvent.keyboard('{Control>}z{/Control}');
				await expect.element(draft).toHaveTextContent(original);
			} else if (action === 'dismiss') {
				await screen.getByRole('button', { name: 'Dismiss rewrite' }).click();
				await expect.element(draft).toHaveTextContent(original);
				expect(onChange).not.toHaveBeenCalled();
			} else {
				await userEvent.keyboard('{Control>}{End}{/Control}');
				await expect.element(screen.getByText(copy.rewriteTargetChanged)).toBeVisible();
				await expect.element(draft).toHaveTextContent(original);
				expect(onChange).not.toHaveBeenCalled();
			}
			await expect
				.element(screen.getByRole('heading', { name: 'Review rewrite' }))
				.not.toBeInTheDocument();
			await expect.element(draft).toHaveTextContent('Adjacent passage remains intact.');
		}
	);

	it('leaves the draft unchanged when a provider returns several lines', async () => {
		const original = 'I built tooling for reliable deployments.';
		const name = studioCopy('en').desk.letterDraft;
		const copy = tailorReviseCopy('en');
		const onChange = vi.fn();
		const screen = await render(LetterEditor, {
			html: `<p>${original}</p>`,
			ariaLabel: name,
			reviseEnabled: true,
			onReviseSelection: vi
				.fn()
				.mockResolvedValue(rewriteResult('First paragraph.\nSecond paragraph.')),
			onChange
		});
		const draft = screen.getByRole('textbox', { name });
		selectPassage(draft.element() as HTMLElement);
		await expect
			.element(screen.getByRole('textbox', { name: copy.selectionLabel }))
			.toHaveValue(original);
		(
			screen.getByRole('button', { name: copy.clarify, exact: true }).element() as HTMLElement
		).click();
		await expect.element(screen.getByText(copy.rewriteNoProposal)).toBeVisible();
		await expect.element(draft).toHaveTextContent(original);
		expect(onChange).not.toHaveBeenCalled();
	});

	it('sends the Shorten action and leaves a non-shorter reply out of the draft', async () => {
		const original = 'I built tooling for reliable deployments.';
		const name = studioCopy('pt').desk.letterDraft;
		const copy = tailorReviseCopy('pt');
		const onChange = vi.fn();
		const onReviseSelection = vi.fn().mockResolvedValue(rewriteResult(original + ' It worked.'));
		const screen = await render(LetterEditor, {
			html: `<p>${original}</p>`,
			ariaLabel: name,
			lang: 'pt',
			reviseEnabled: true,
			onReviseSelection,
			onChange
		});
		const draft = screen.getByRole('textbox', { name });
		selectPassage(draft.element() as HTMLElement);
		const shorten = screen.getByRole('button', { name: 'Encurtar', exact: true });
		await expect.element(shorten).toBeVisible();
		(shorten.element() as HTMLElement).click();
		await expect.element(screen.getByText(copy.rewriteNoProposal)).toBeVisible();
		expect(onReviseSelection).toHaveBeenCalledWith(expect.objectContaining({ action: 'shorten' }));
		expect(onChange).not.toHaveBeenCalled();
		await expect.element(draft).toHaveTextContent(original);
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
