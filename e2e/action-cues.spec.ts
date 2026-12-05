import { expect, test } from '@playwright/test';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';
import type { Profile } from '../src/lib/domain/profile';

// Exercise interactive controls on the built app, without dev dependency reloads.
test.use({ baseURL: 'http://127.0.0.1:4318' });

for (const theme of ['light', 'dark'] as const) {
	test(`labeled studio actions distinguish add, remove, and caution in ${theme}`, async ({
		page
	}) => {
		const data = axeManualStudioState(theme);
		const profile = JSON.parse(data[AXE_STORAGE_KEYS.profile]) as Profile;
		profile.needsUserInput = ['skills'];
		data[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
		await page.addInitScript((seed) => {
			for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
		}, data);
		if (theme === 'dark') await page.setViewportSize({ width: 390, height: 844 });

		await page.goto('/app');
		const create = page.getByRole('link', { name: 'New application' });
		await expect(create).toHaveClass(/action-add/);
		await expect(create).toHaveCSS(
			'background-color',
			theme === 'dark' ? 'rgb(28, 65, 66)' : 'rgb(230, 243, 236)'
		);
		await expect(create.locator('svg')).toHaveAttribute('aria-hidden', 'true');

		await page.goto('/app/profile');
		const add = page.getByRole('button', { name: 'Add accomplishment' }).first();
		await expect(add).toHaveClass(/action-add/);
		await expect(add.locator('svg')).toBeVisible();
		const remove = page.getByRole('button', { name: 'Remove accomplishment 1' }).first();
		await expect(remove).toHaveClass(/action-danger/);
		await expect(remove).toHaveCSS(
			'background-color',
			theme === 'dark' ? 'rgb(84, 45, 59)' : 'rgb(249, 229, 230)'
		);
		const review = page.getByRole('status').filter({ hasText: 'Needs review' });
		await expect(review).toHaveCSS(
			'background-color',
			theme === 'dark' ? 'rgb(79, 53, 43)' : 'rgb(250, 236, 221)'
		);
		expect(
			await review
				.locator('.status-note__label')
				.evaluate((label) => getComputedStyle(label, '::before').maskImage)
		).not.toBe('none');
		await remove.focus();
		await expect(remove).toBeFocused();
	});
}

test('stopping ordinary progress stays neutral; discarding it requires a distinct confirmation', async ({
	page
}) => {
	const jobPaste = 'Synthetic unfinished job notes for a role building reliable data pipelines.';
	await page.addInitScript(
		({ seed, draft }) => {
			for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
			sessionStorage.setItem('intro-application-wizard-v1', JSON.stringify(draft));
		},
		{
			seed: axeManualStudioState('light'),
			draft: {
				draftVersion: 2,
				step: 'job',
				jobUrl: '',
				jobPaste,
				companyWebsite: '',
				companyNotes: '',
				job: null,
				facts: [],
				outputs: [],
				updatedAt: '2026-01-15T12:00:00.000Z'
			}
		}
	);

	await page.goto('/app/applications/new');
	const text = page.getByRole('textbox', { name: 'Job description (paste fallback)' });
	await expect(text).toHaveValue(jobPaste);
	const cancel = page.getByRole('button', { name: 'Cancel', exact: true });
	await expect(cancel).toHaveClass(/action-cancel/);
	await expect(cancel).not.toHaveClass(/action-danger/);
	await cancel.click();

	const dialog = page.getByRole('dialog', { name: /draft is not finished/i });
	await expect(dialog.getByRole('button', { name: 'Continue', exact: true })).toHaveClass(
		/action-danger/
	);
	const keep = dialog.getByRole('button', { name: 'Cancel', exact: true });
	await expect(keep).toHaveClass(/action-cancel/);
	await expect(keep).not.toHaveClass(/action-danger/);
	await keep.click();
	await expect(dialog).toBeHidden();
	await expect(text).toHaveValue(jobPaste);
});
