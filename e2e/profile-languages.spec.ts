import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { profileStorageKey } from '../src/lib/profile/slots';
import { PROFILE_STORAGE_KEY, emptyProfile } from '../src/lib/domain/profile';

const legacy = emptyProfile({ id: 'archived', identity: { fullName: 'Archived Example' } });
const english = [
	'Contact',
	'https://www.linkedin.com/in/example',
	'Top Skills',
	'TypeScript',
	'Languages',
	'English',
	'Alex Example',
	'Platform Engineer',
	'Summary',
	'Built the release dashboard for the operations team and maintained it across three deployments.',
	'Experience',
	'Blue Workshop',
	'Platform Engineer',
	'January 2020 - January 2024 (4 years)',
	'Improved the tooling for the platform and reduced deployment times.'
];
const portuguese = [
	'Alex Exemplo',
	'Resumo',
	'Desenvolveu a plataforma para o time de operações e manteve o serviço em produção.',
	'Experiência',
	'Engenheiro de plataforma',
	'Blue Workshop | Curitiba, Brasil | Jan 2020 - Jan 2024',
	'- Implementou a melhoria para o atendimento e reduziu o tempo de espera.',
	'Competências',
	'TypeScript'
];

async function upload(page: Page, lines: string[], source: 'cv' | 'linkedin') {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const sheet = doc.addPage();
	lines.forEach((text, i) => sheet.drawText(text, { x: 30, y: 800 - i * 17, font, size: 11 }));
	await page
		.locator('input[type=file]')
		.nth(source === 'cv' ? 0 : 1)
		.setInputFiles({
			name: source + '.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from(await doc.save())
		});
}

async function snapshot(page: Page) {
	return page.evaluate(
		([old, pt, en]) => ({
			legacy: localStorage.getItem(old),
			pt: localStorage.getItem(pt),
			en: localStorage.getItem(en)
		}),
		[PROFILE_STORAGE_KEY, profileStorageKey('pt'), profileStorageKey('en')]
	);
}

test('blocks EN LinkedIn from PT-BR, then imports separately only after confirmation', async ({
	page
}) => {
	await page.addInitScript(
		({ key, archive }) => {
			localStorage.setItem(
				'intro-ai-connection-v1',
				JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
			);
			localStorage.setItem(
				'intro-studio-lang-v1',
				localStorage.getItem('intro-studio-lang-v1') ?? 'pt'
			);
			localStorage.setItem(key, archive);
		},
		{ key: PROFILE_STORAGE_KEY, archive: JSON.stringify(legacy) }
	);
	await page.goto('/app/profile');
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
	await upload(page, portuguese, 'cv');
	await expect(page.getByRole('heading', { name: 'Alex Exemplo' })).toBeVisible();
	const before = await snapshot(page);
	expect(before.en).toBeNull();
	expect(before.legacy).toBe(JSON.stringify(legacy));
	expect(JSON.parse(before.pt!).experience[0].title).toBe('Engenheiro de plataforma');

	await page.getByRole('button', { name: 'Importar', exact: true }).click();
	await upload(page, english, 'linkedin');
	const blocker = page.locator('#profile-language-blocker');
	await expect(blocker).toBeFocused();
	await expect(blocker).toContainText('Nada foi salvo.');
	expect(await snapshot(page)).toEqual(before);

	await page.getByRole('button', { name: 'Mudar para Inglês e revisar' }).click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page.locator('#profile-language-ready')).toBeFocused();
	expect(await snapshot(page)).toEqual(before);
	await page.getByRole('button', { name: 'Import into this profile' }).click();
	await expect(page.getByRole('heading', { name: 'Alex Example' })).toBeVisible();
	const after = await snapshot(page);
	expect(after.pt).toBe(before.pt);
	expect(after.legacy).toBe(before.legacy);
	expect(JSON.parse(after.en!).id).not.toBe(JSON.parse(after.pt!).id);
	expect(JSON.parse(after.en!).experience[0].title).toBe('Platform Engineer');

	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await upload(page, [...english, portuguese[2]], 'linkedin');
	await expect(blocker).toContainText('This content mixes English and Portuguese.');
	await expect(blocker.getByRole('button', { name: /Switch/ })).toHaveCount(0);
	expect(await snapshot(page)).toEqual(after);

	await page.getByRole('button', { name: 'PT', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Alex Exemplo' })).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Alex Exemplo' })).toBeVisible();
	expect(await snapshot(page)).toEqual(after);
});

for (const source of ['paste', 'pdf'] as const) {
	test(`blocks a short English accomplishment in a PT-BR CV (${source})`, async ({ page }) => {
		await page.addInitScript(
			({ pt, en, archive, old, ptProfile, enProfile }) => {
				localStorage.setItem('intro-studio-lang-v1', 'pt');
				localStorage.setItem(
					'intro-ai-connection-v1',
					JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
				);
				localStorage.setItem(pt, JSON.stringify(ptProfile));
				localStorage.setItem(en, JSON.stringify(enProfile));
				localStorage.setItem(old, JSON.stringify(archive));
			},
			{
				pt: profileStorageKey('pt'),
				en: profileStorageKey('en'),
				old: PROFILE_STORAGE_KEY,
				archive: legacy,
				ptProfile: emptyProfile({ id: 'pt-fixture', identity: { fullName: 'PT Fixture' } }),
				enProfile: emptyProfile({ id: 'en-fixture', identity: { fullName: 'EN Fixture' } })
			}
		);
		await page.goto('/app/profile');
		await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
		await page.getByRole('button', { name: 'Importar', exact: true }).click();
		const before = await snapshot(page);
		const lines = [...portuguese];
		lines.splice(7, 0, '- Reduced delivery lead time.');
		if (source === 'pdf') {
			await upload(page, lines, 'cv');
		} else {
			await page.getByRole('textbox', { name: 'Texto completo do CV' }).click();
			for (const [i, line] of lines.entries()) {
				if (i) await page.keyboard.press('Enter');
				await page.keyboard.insertText(line);
			}
			await page.getByRole('button', { name: 'Adicionar CV colado' }).click();
		}
		const blocker = page.locator('#profile-language-blocker');
		await expect(blocker).toBeFocused();
		await expect(blocker).toContainText('Este conteúdo mistura inglês e português.');
		await expect(blocker.getByRole('button', { name: /Mudar/ })).toHaveCount(0);
		expect(await snapshot(page)).toEqual(before);
	});
}
