import { expect, test } from '@playwright/test';
import { axeManualStudioState } from '../src/lib/testing/axe-routes';

// Exercise interactive controls on the built app, without dev dependency reloads.
test.use({ baseURL: 'http://127.0.0.1:4318' });

const imported = '+1 (202) 555-0123 ext. 47';

test('formats edited profile numbers locally without rewriting untouched or unverified values', async ({
	page
}) => {
	await page.addInitScript(
		({ fixture, untouched }) => {
			for (const [key, value] of Object.entries(fixture)) {
				if (localStorage.getItem(key)) continue;
				if (key !== 'intro-profile-v1:en') localStorage.setItem(key, value);
				else {
					const profile = JSON.parse(value);
					profile.identity.phone = untouched;
					localStorage.setItem(key, JSON.stringify(profile));
				}
			}
		},
		{ fixture: axeManualStudioState('light'), untouched: imported }
	);

	await page.goto('/app/profile');
	const number = page.getByLabel('Phone', { exact: true });
	const country = page.getByRole('combobox', { name: 'Country calling code' });
	const save = page.getByRole('button', { name: 'Save profile' });
	const stored = () =>
		page.evaluate(
			() => JSON.parse(localStorage.getItem('intro-profile-v1:en') ?? '{}').identity.phone
		);

	await expect(number).toHaveValue(imported);
	await expect(number).toHaveAttribute('type', 'tel');
	await country.selectOption('BR');
	await expect(country).toHaveValue('BR');
	await save.click();
	expect(await stored()).toBe(imported);

	await number.fill('(11) 98765-4321');
	await number.press('Tab');
	await expect(number).toHaveValue('+55 11 98765 4321');
	await save.click();
	expect(await stored()).toBe('+55 11 98765 4321');

	await number.fill('+1 (202) 555-0123');
	await number.press('Tab');
	await expect(number).toHaveValue('+1 202 555 0123');
	await expect(country).toHaveValue('US');

	await number.fill('123');
	await number.press('Tab');
	await expect(page.getByText('Check the country code if needed.', { exact: false })).toBeVisible();
	await expect(save).toBeEnabled();
	await save.click();
	expect(await stored()).toBe('123');

	await number.fill('');
	await save.click();
	expect(await stored()).toBe('');
});
