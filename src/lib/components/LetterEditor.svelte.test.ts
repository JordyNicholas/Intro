import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import axe from 'axe-core';
import LetterEditor from './LetterEditor.svelte';
import { formatAxeViolations, partitionAxeViolations } from '$lib/testing/axe';
import { studioCopy } from '$lib/ux/studio-copy';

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
});
