import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TemplatePicker from './TemplatePicker.svelte';
import { TAILOR_REVISE_FIXTURES } from '$lib/ui/tailor-revise-view.fixtures';
import { studioCopy } from '$lib/ux/studio-copy';

describe('TemplatePicker', () => {
	it('renders translated PT labels from the studio dictionaries', async () => {
		const pt = studioCopy('pt');
		const screen = await render(TemplatePicker, {
			templates: TAILOR_REVISE_FIXTURES.cvTemplates,
			selectedId: TAILOR_REVISE_FIXTURES.cvTemplates[0]!.id,
			onSelect: () => undefined,
			lang: 'pt',
			browseHref: '/app/templates'
		});
		await expect.element(screen.getByText(pt.pickers.cvTemplate)).toBeVisible();
		await expect.element(screen.getByText(pt.pickers.clickPreview)).toBeVisible();
		await expect
			.element(screen.getByRole('listbox', { name: pt.pickers.cvTemplates }))
			.toBeVisible();
		await expect.element(screen.getByText(pt.desk.browseTemplates)).toBeVisible();
		expect(screen.container.textContent).toContain(pt.pickers.browseSources);
		expect(screen.container.textContent).not.toContain(studioCopy('en').pickers.cvTemplate);
	});
});
