import { expect, test } from '@playwright/test';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';
import type { Profile } from '../src/lib/domain/profile';

test.beforeEach(async ({ page }) => {
	const state = axeManualStudioState('light');
	const profile: Profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]);
	profile.experience[0].start = '2018';
	profile.experience[0].end = 'Present';
	profile.certifications = ['Legacy cloud credential'];
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	await page.addInitScript((data) => {
		for (const [key, value] of Object.entries(data)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);
});

test('edit a bullet and a structured certification without inventing date precision', async ({
	page
}) => {
	await page.goto('/app/profile');
	const first = page.getByRole('textbox', { name: 'Accomplishment 1' });
	await expect(first).toHaveValue('Shipped the billing API');
	await first.press('Enter');
	const second = page.getByRole('textbox', { name: 'Accomplishment 2' });
	await expect(second).toBeFocused();
	await second.fill('Wrote useful regression tests.');
	await page.getByRole('button', { name: /Start 2018/ }).click();
	const calendar = page.getByRole('dialog', { name: 'Start' });
	await calendar.getByLabel('Year', { exact: true }).selectOption('2017');
	await calendar.getByRole('button', { name: 'Use year only' }).click();
	await expect(page.getByRole('button', { name: 'Start 2017' })).toBeFocused();

	const certs = page.getByRole('region', { name: 'Certifications' });
	await expect(certs.getByRole('textbox', { name: 'Certification name' })).toHaveValue(
		'Legacy cloud credential'
	);
	await certs.getByRole('button', { name: 'Add certification' }).click();
	const newCert = certs.getByRole('group', { name: 'Certification 2' });
	await expect(newCert.getByRole('textbox', { name: 'Certification name' })).toBeFocused();
	await newCert.getByRole('textbox', { name: 'Issuing organization' }).fill('Example Institute');
	await newCert.getByRole('textbox', { name: 'Certification name' }).fill('Application Quality');
	await newCert.getByRole('button', { name: 'Issue date Choose date' }).click();
	const issued = page.getByRole('dialog', { name: 'Issue date' });
	await issued.getByLabel('Year', { exact: true }).selectOption('2024');
	await issued.getByRole('button', { name: 'February', exact: true }).click();
	await page.getByRole('button', { name: 'Save profile' }).click();
	await page.reload();
	await expect(newCert.getByRole('textbox', { name: 'Issuing organization' })).toHaveValue(
		'Example Institute'
	);
	await expect(second).toHaveValue('Wrote useful regression tests.');
	const saved: Profile = await page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key)!),
		AXE_STORAGE_KEYS.profile
	);
	expect(saved.experience[0]).toMatchObject({ start: '2017', end: 'Present' });
	expect(saved.certifications?.[1]).toMatchObject({
		name: 'Application Quality',
		issuer: 'Example Institute',
		issued: '2024-02'
	});
});

test('expanded rich CV paste sends only text and semantic bullets to ingestion', async ({
	page
}) => {
	await page.goto('/app/profile');
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	const editor = page.getByRole('textbox', { name: 'Full CV copy' });
	await expect(editor).toHaveAttribute('contenteditable', 'true');
	await editor.fill(
		'Synthetic engineer profile for Intro.\nExperience\nBuilt accessible applications.'
	);
	await editor.press('End');
	await page.getByRole('button', { name: 'Bulleted list' }).click();
	const request = page.waitForRequest((r) => r.url().endsWith('/api/profile/ingest-paste'));
	await page.getByRole('button', { name: 'Add CV paste' }).click();
	const body = (await request).postDataJSON();
	expect(body.text).toContain('• ');
	expect(body.text).toContain('Built accessible applications.');
	expect(body.text).not.toMatch(/<\/?(?:p|li|ul)>/);
});

test('chrome is seamless and language and gallery disclosure reuse brief motion', async ({
	page
}) => {
	await page.setViewportSize({ width: 1100, height: 800 });
	await page.goto('/app/templates');
	await expect(page.locator('.studio-header')).toHaveCSS('border-bottom-width', '0px');
	await expect(page.locator('.studio-rail-content')).toHaveCSS('border-right-width', '0px');
	await expect(page.getByRole('link', { name: 'Change connection' })).toHaveCSS(
		'font-size',
		'12.8px'
	);
	await page.evaluate(() => {
		const workspace = document.querySelector('.studio-workspace')!;
		const root = document.documentElement;
		const animate = workspace.animate.bind(workspace);
		workspace.animate = (...args: Parameters<Element['animate']>) => {
			root.dataset.localeAnimated = 'true';
			return animate(...args);
		};
	});
	await page.getByRole('button', { name: 'PT', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
	await expect(page.locator('html')).toHaveAttribute('data-locale-animated', 'true');
	await page.getByRole('button', { name: 'EN', exact: true }).click();
	const build = page.getByRole('button', { name: /Build your own/ });
	await build.click();
	await expect(build).toHaveAttribute('aria-expanded', 'true');
	await expect(page.getByRole('button', { name: 'Save blank order' })).toBeVisible();
	await build.click();
	await expect(build).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByRole('button', { name: 'Save blank order' })).toBeHidden();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.locator('html').evaluate((e) => delete e.dataset.localeAnimated);
	await page.getByRole('button', { name: 'PT', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
	await expect(page.locator('html')).not.toHaveAttribute('data-locale-animated', 'true');
});

test('custom application date filters choose full dates inside the modal', async ({ page }) => {
	await page.goto('/app');
	await page.getByRole('button', { name: 'Filters', exact: true }).click();
	const filter = page.getByRole('dialog', { name: 'Filter applications' });
	await filter.getByLabel('Date range').selectOption('custom');
	const from = filter.getByRole('button', { name: 'From Choose date' });
	await from.click();
	const picker = page.getByRole('dialog', { name: 'From', exact: true });
	await picker.getByLabel('Year', { exact: true }).selectOption('2026');
	await picker.getByLabel('Month', { exact: true }).selectOption('1');
	await picker.getByRole('button', { name: /January 15, 2026/ }).click();
	await expect(filter.getByRole('button', { name: /From Jan 15, 2026/ })).toBeFocused();
	await filter.getByRole('button', { name: 'To Choose date' }).click();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog', { name: 'To', exact: true })).toBeHidden();
	await expect(filter).toBeVisible();
	await filter.getByRole('button', { name: 'Apply filters' }).click();
	await expect(filter).toBeHidden();
	await expect(page.getByRole('button', { name: 'Filters, 1 applied' })).toBeFocused();
});
