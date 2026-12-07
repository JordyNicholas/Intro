import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { emptyProfile, PROFILE_STORAGE_KEY, type Profile } from '../src/lib/domain/profile';
import { platformCase } from '../src/lib/eval/held-out/ai-engineering-fixtures';
import { axeManualStudioState } from '../src/lib/testing/axe-routes';

const reviewed = emptyProfile({
	id: 'profile-reviewed',
	identity: { fullName: 'Luisa Exemplo' },
	experience: platformCase.roles.map(({ id, employer, title, end, achievement }) => ({
		id,
		company: employer,
		title,
		start: id === 'systems' ? '2021-01' : '2023-01',
		end,
		bullets: [achievement]
	})),
	rawSources: [
		{
			kind: 'pdf',
			label: 'Reviewed CV.pdf',
			capturedAt: '2026-12-06T10:00:00.000Z',
			cvSectionOrder: ['education', 'experience', 'certifications']
		}
	]
});

async function openReview(page: Page, lang: 'en' | 'pt') {
	await page.addInitScript(
		(data) => {
			for (const [key, value] of Object.entries(data)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		},
		{
			...axeManualStudioState(lang === 'en' ? 'light' : 'dark'),
			'intro-studio-lang-v1': lang,
			[PROFILE_STORAGE_KEY]: JSON.stringify(reviewed)
		}
	);
	await page.goto('/app/profile');
	await expect(page.locator('[data-review-order=source]')).toContainText('Reviewed CV.pdf');
}

async function uploadLinkedIn(page: Page, lang: 'en' | 'pt') {
	await page
		.getByRole('button', { name: lang === 'en' ? 'Import' : 'Importar', exact: true })
		.click();
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const sheet = doc.addPage([612, 792]);
	platformCase.linkedin.lines.forEach((text, index) =>
		sheet.drawText(text, { x: 54, y: 740 - index * 21, font, size: 12 })
	);
	await page
		.locator('input[type=file]')
		.nth(1)
		.setInputFiles({
			name: 'Paired export.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from(await doc.save())
		});
	const title = lang === 'en' ? 'Review LinkedIn dates' : 'Revise as datas do LinkedIn';
	await expect(page.getByRole('heading', { name: title })).toBeFocused();
	return page.getByRole('region', { name: title });
}

async function stored(page: Page): Promise<Profile> {
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), PROFILE_STORAGE_KEY);
}

test('keeps the saved profile untouched until the user accepts the LinkedIn date', async ({
	page
}) => {
	await openReview(page, 'en');
	const panel = await uploadLinkedIn(page, 'en');
	await expect(panel).toContainText('LinkedIn PDF · Paired export.pdf');
	const role = panel.getByRole('group', { name: /Analista de Sistemas.*Start date/ });
	await expect(role.getByRole('radio')).toHaveCount(2);
	const apply = panel.getByRole('button', { name: 'Apply import' });
	await expect(apply).toBeDisabled();
	expect(await stored(page)).toEqual(reviewed);

	await role.getByRole('radio', { name: /Use LinkedIn date: fevereiro de 2021/ }).check();
	expect(await stored(page)).toEqual(reviewed);
	await apply.click();
	await expect(page.getByRole('button', { name: 'Review', exact: true })).toBeFocused();
	await expect(page.locator('[data-review-order=source]')).toContainText('Reviewed CV.pdf');

	const accepted = await stored(page);
	expect(accepted.experience).toEqual(
		reviewed.experience.map((row) =>
			row.id === 'systems' ? { ...row, start: platformCase.linkedin.earlierStart } : row
		)
	);
	expect(accepted.rawSources.map((source) => source.label)).toEqual([
		'Reviewed CV.pdf',
		'LinkedIn PDF · Paired export.pdf'
	]);
	await page.reload();
	await expect(page.getByText(/LinkedIn PDF · Paired export.pdf/)).toBeVisible();
	expect(await stored(page)).toEqual(accepted);
});

test('offers keep, discard, and reload recovery in PT-BR on a narrow screen', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openReview(page, 'pt');
	let panel = await uploadLinkedIn(page, 'pt');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await panel.getByRole('button', { name: 'Descartar importação' }).click();
	await expect(panel).toHaveCount(0);
	expect(await stored(page)).toEqual(reviewed);

	panel = await uploadLinkedIn(page, 'pt');
	await page.reload();
	await expect(panel).toHaveCount(0);
	expect(await stored(page)).toEqual(reviewed);
	panel = await uploadLinkedIn(page, 'pt');
	await panel.getByRole('radio', { name: /Manter data do perfil: 2021-01/ }).check();
	await panel.getByRole('button', { name: 'Aplicar importação' }).click();
	await expect(panel).toHaveCount(0);
	const accepted = await stored(page);
	expect(accepted.experience).toEqual(reviewed.experience);
	expect(accepted.rawSources).toHaveLength(2);
});

test('does not overwrite a newer saved profile while the date review is open', async ({ page }) => {
	await openReview(page, 'en');
	const panel = await uploadLinkedIn(page, 'en');
	const newer = { ...reviewed, summary: 'Edited in a different window.' };
	await page.evaluate(
		([key, value]) => localStorage.setItem(key, value),
		[PROFILE_STORAGE_KEY, JSON.stringify(newer)]
	);
	await panel.getByRole('radio', { name: /Use LinkedIn date/ }).check();
	await panel.getByRole('button', { name: 'Apply import' }).click();
	await expect(panel.getByRole('alert')).toContainText('Your saved profile changed');
	expect(await stored(page)).toEqual(newer);
});
