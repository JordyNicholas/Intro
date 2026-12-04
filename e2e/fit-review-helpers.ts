import { expect, type Page } from '@playwright/test';

export async function reviewFit(page: Page, openFit = true) {
	const workspace = page.getByRole('group', { name: /Application workspace|Áreas da candidatura/ });
	const fit = workspace.getByRole('button', { name: /^(Fit|Aderência)$/ });
	if (openFit && (await fit.getAttribute('aria-pressed')) !== 'true') await fit.click();
	const pending = page.locator('[data-fit-decision="pending"]');
	while (await pending.count()) {
		const first = pending.first();
		const choice = first.getByRole('combobox');
		const supported = await choice.locator('option[value="supported"]').count();
		await choice.selectOption(supported ? 'supported' : 'gap');
		await first.getByRole('button', { name: /Confirm decision|Confirmar conclusão/ }).click();
	}
	const complete = page.getByRole('button', {
		name: /Complete Fit review|Concluir revisão de aderência/
	});
	if (await complete.isVisible()) {
		await expect(complete).toBeEnabled();
		await complete.click();
	}
}
