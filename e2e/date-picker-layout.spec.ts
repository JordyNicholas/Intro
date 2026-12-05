import { expect, test } from '@playwright/test';
import type { Profile } from '../src/lib/domain/profile';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';

for (const theme of ['light', 'dark'] as const) {
	test(`month picker is centered and keeps date precision in ${theme}`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const state = axeManualStudioState(theme);
		const profile: Profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]);
		profile.experience[0].start = '2017-01';
		state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
		await page.addInitScript((data) => {
			for (const [key, value] of Object.entries(data)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		}, state);
		await page.goto('/app/profile');

		const trigger = page.getByRole('button', { name: /Start Jan 2017/ });
		await trigger.press('Enter');
		const picker = page.getByRole('dialog', { name: 'Start', exact: true });
		const year = picker.getByRole('combobox', { name: 'Year', exact: true });
		const previous = picker.getByRole('button', { name: 'Previous year' });
		const next = picker.getByRole('button', { name: 'Next year' });
		const january = picker.getByRole('button', { name: 'January', exact: true });
		await expect(january).toHaveText('Jan');
		await expect(january).toHaveAttribute('aria-pressed', 'true');
		await expect(picker.getByRole('group', { name: 'Month', exact: true })).toHaveCSS(
			'grid-template-columns',
			/^([\d.]+px ){3}[\d.]+px$/
		);

		const center = (rect: { x: number; width: number } | null) => {
			if (!rect) throw new Error('Expected visible date control');
			return rect.x + rect.width / 2;
		};
		const centerLine = center(await picker.boundingBox());
		expect(Math.abs(center(await year.boundingBox()) - centerLine)).toBeLessThan(2);
		expect(
			Math.abs(
				(center(await previous.boundingBox()) + center(await next.boundingBox())) / 2 - centerLine
			)
		).toBeLessThan(2);

		await next.click();
		await expect(year).toHaveValue('2018');
		await expect(january).toHaveAttribute('aria-pressed', 'false');
		await previous.click();
		await expect(january).toHaveAttribute('aria-pressed', 'true');
		await year.selectOption('2014');
		await picker.getByRole('button', { name: 'Use year only' }).click();
		await expect(page.getByRole('button', { name: 'Start 2014', exact: true })).toBeFocused();
	});
}
