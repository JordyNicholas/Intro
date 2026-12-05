import { expect, test } from '@playwright/test';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';

test.beforeEach(async ({ page }) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]);
	profile.identity.location = 'Old location';
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	await page.addInitScript((state) => {
		for (const [key, value] of Object.entries(state)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);
});

test('location is manual by default and only sends a new opted-in city query', async ({ page }) => {
	const sent: unknown[] = [];
	await page.route('**/api/profile/location-suggestions', async (route) => {
		sent.push(route.request().postDataJSON());
		await route.fulfill({ json: { status: 'ok', labels: ['Campinas, São Paulo, Brasil'] } });
	});
	await page.goto('/app/profile');
	const card = page.getByRole('region', { name: 'Contact details' });
	const field = card.getByRole('textbox', { name: 'Location', exact: true });
	await expect(field).toHaveValue('Old location');
	await field.fill('My manual entry');
	const searchToggle = card.getByRole('button', { name: 'Search cities online' });
	await searchToggle.click();
	const search = card.getByRole('combobox', { name: 'City or region' });
	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();
	expect(sent).toEqual([]);
	await search.fill('Campinas');
	await expect(card.getByRole('option', { name: 'Campinas, São Paulo, Brasil' })).toBeVisible();
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(field).toHaveValue('Campinas, São Paulo, Brasil');
	await expect(searchToggle).toBeFocused();
	expect(sent).toEqual([{ query: 'Campinas', lang: 'en' }]);
	await page.getByRole('button', { name: 'Save profile' }).click();
	await page.reload();
	await expect(field).toHaveValue('Campinas, São Paulo, Brasil');
});

test('an unconfigured search still allows an offline location to be saved', async ({ page }) => {
	await page.route('**/api/profile/location-suggestions', (route) =>
		route.fulfill({ status: 503, json: { status: 'disabled' } })
	);
	await page.goto('/app/profile');
	const card = page.getByRole('region', { name: 'Contact details' });
	await card.getByRole('button', { name: 'Search cities online' }).click();
	await card.getByRole('combobox', { name: 'City or region' }).fill('Campinas');
	await expect(card.getByText('Online search isn’t configured.', { exact: false })).toBeVisible();
	const field = card.getByRole('textbox', { name: 'Location', exact: true });
	await field.fill('São Paulo, Brazil');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await page.reload();
	await expect(field).toHaveValue('São Paulo, Brazil');
});
