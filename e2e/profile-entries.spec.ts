import { expect, test } from '@playwright/test';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';
import type { Profile } from '../src/lib/domain/profile';

test('profile rows store optional levels and link titles without guessing from imports', async ({
	page
}) => {
	const data = axeManualStudioState('dark');
	const fixture: Profile = JSON.parse(data[AXE_STORAGE_KEYS.profile]);
	fixture.languages = ['English (native)', 'Portuguese'];
	data[AXE_STORAGE_KEYS.profile] = JSON.stringify(fixture);
	await page.addInitScript((state) => {
		for (const [key, value] of Object.entries(state)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, data);
	await page.goto('/app/profile');
	const skills = page.getByRole('group', { name: 'Skills', exact: true });
	await expect(skills.getByRole('combobox', { name: 'Level' }).first()).toHaveValue('');
	await skills.getByRole('button', { name: 'Add skill' }).click();
	await expect(skills.getByRole('textbox', { name: 'Skill' }).last()).toBeFocused();
	await skills.getByRole('textbox', { name: 'Skill' }).last().fill('Accessibility testing');
	await skills.getByRole('combobox', { name: 'Level' }).last().selectOption('advanced');
	const languages = page.getByRole('group', { name: 'Languages', exact: true });
	await expect(languages.getByRole('combobox', { name: 'Level' }).first()).toHaveValue('native');
	await expect(languages.getByRole('combobox', { name: 'Level' }).last()).toHaveValue('');
	await languages.getByRole('combobox', { name: 'Level' }).last().selectOption('custom');
	await languages.getByRole('textbox', { name: 'Describe the level' }).fill('Professional working');
	const links = page.getByRole('group', { name: 'Links', exact: true });
	await links.getByRole('button', { name: 'Add link' }).click();
	await links.getByRole('textbox', { name: 'Link title' }).fill('Portfolio');
	await links.getByRole('textbox', { name: 'URL' }).fill('not a link');
	const save = page.getByRole('button', { name: 'Save profile' });
	await expect(save).toBeDisabled();
	await links.getByRole('textbox', { name: 'URL' }).fill('https://example.com/Portfolio');
	await save.click();
	await page.reload();
	await expect(links.getByRole('textbox', { name: 'Link title' })).toHaveValue('Portfolio');
	await expect(skills.getByRole('combobox', { name: 'Level' }).last()).toHaveValue('advanced');
	await expect(languages.getByRole('textbox', { name: 'Describe the level' })).toHaveValue(
		'Professional working'
	);
	const stored: Profile = await page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key)!),
		AXE_STORAGE_KEYS.profile
	);
	expect(stored.skills).toContain('Accessibility testing');
	expect(stored.skills).not.toContain('Accessibility testing (Advanced)');
	expect(stored.entryDetails?.languages).toEqual([
		{ key: 'English', label: 'native' },
		{ key: 'Portuguese', label: 'Professional working' }
	]);
});
