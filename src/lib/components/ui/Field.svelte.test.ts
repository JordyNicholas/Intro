import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Field from './Field.svelte';

describe('M3 Field', () => {
	it('wires label, hint, and error to the control', async () => {
		const screen = await render(Field, {
			id: 'job-url',
			label: 'Job post URL',
			hint: 'URL first',
			error: 'Add a job URL or paste at least 40 characters of the posting.',
			value: ''
		});
		const input = screen.getByRole('textbox', { name: 'Job post URL' });
		await expect.element(input).toBeVisible();
		expect(input.element().getAttribute('aria-invalid')).toBe('true');
		expect(input.element().getAttribute('aria-describedby')).toContain('job-url-hint');
		expect(input.element().getAttribute('aria-describedby')).toContain('job-url-error');
		await expect
			.element(screen.getByText('Add a job URL or paste at least 40 characters of the posting.'))
			.toBeVisible();
	});

	it('keeps a readonly control focusable', async () => {
		const screen = await render(Field, {
			id: 'revise-selection',
			label: 'Selected passage',
			value: 'Jane Doe platform draft.',
			multiline: true,
			readonly: true
		});
		const field = screen.getByRole('textbox', { name: 'Selected passage' });
		expect(field.element().hasAttribute('disabled')).toBe(false);
		expect(field.element().hasAttribute('readonly')).toBe(true);
		await field.click();
		await expect.element(field).toHaveFocus();
	});
});
