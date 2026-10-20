import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import StudioLangHostSwitch from './StudioLangHostSwitch.svelte';

describe('StudioLangHost', () => {
	it('updates copy when lang changes', async () => {
		const screen = await render(StudioLangHostSwitch);
		await expect.element(screen.getByText('Next')).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'to-pt' }));
		await expect.element(screen.getByText('Próximo')).toBeVisible();
	});
});
