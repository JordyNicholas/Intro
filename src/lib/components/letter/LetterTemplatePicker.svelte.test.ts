import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import LetterTemplatePicker from './LetterTemplatePicker.svelte';
import { TAILOR_REVISE_FIXTURES } from '$lib/ui/tailor-revise-view.fixtures';
import { studioCopy } from '$lib/ux/studio-copy';

describe('LetterTemplatePicker', () => {
	it('renders translated PT labels from the studio dictionaries', async () => {
		const pt = studioCopy('pt');
		const screen = await render(LetterTemplatePicker, {
			templates: TAILOR_REVISE_FIXTURES.letterTemplates,
			selectedId: TAILOR_REVISE_FIXTURES.letterTemplates[0]!.id,
			onSelect: () => undefined,
			lang: 'pt'
		});
		await expect.element(screen.getByText(pt.pickers.letterModel)).toBeVisible();
		await expect
			.element(screen.getByRole('listbox', { name: pt.pickers.letterModels }))
			.toBeVisible();
		expect(screen.container.textContent).toContain(pt.pickers.paragraphs);
		expect(screen.container.textContent).not.toContain(studioCopy('en').pickers.letterModel);
		expect(screen.container.textContent).not.toContain('paragraphs');
	});
});
