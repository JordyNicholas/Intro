import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { extractText } from 'unpdf';

// Use the built app so first-click downloads do not depend on Vite dev pre-bundling.
test.use({ baseURL: 'http://127.0.0.1:4318' });

const cases = [
	{
		name: 'English US Letter',
		lang: 'en',
		cvTemplateId: 'harvard-college',
		letterTemplateId: 'harvard-mcs',
		title: 'Platform Engineer',
		summary: 'Builds reliable platforms.',
		bullet: 'Shipped the billing API',
		edit: 'Reviewed the application.',
		nextCv: 'Currículo Estratégico (BR)',
		nextLetter: 'Carta Formal (BR)',
		posting: 'Acme Cloud is hiring a Platform Engineer to build data platforms with TypeScript.',
		paper: 'letter',
		pdfSize: [612, 792],
		docxSize: [12240, 15840]
	},
	{
		name: 'Brazilian Portuguese A4',
		lang: 'pt',
		cvTemplateId: 'br-estrategico',
		letterTemplateId: 'br-formal',
		title: 'Engenheira de Plataforma',
		summary: 'Desenvolve plataformas confiáveis.',
		bullet: 'Desenvolveu a API de faturamento',
		edit: 'Revisei a candidatura.',
		nextCv: 'Harvard College',
		nextLetter: 'Harvard MCS',
		posting:
			'A Acme Cloud busca Engenheira de Plataforma para desenvolver sistemas com TypeScript.',
		paper: 'a4',
		pdfSize: [595.28, 841.89],
		docxSize: [11906, 16838]
	}
] as const;

async function downloadBytes(button: Locator): Promise<Buffer> {
	const [download] = await Promise.all([button.page().waitForEvent('download'), button.click()]);
	return readFile(await download.path());
}

async function inspectDraft(
	draft: Locator,
	fixture: (typeof cases)[number],
	expectedText: string[]
): Promise<void> {
	await expect(draft.locator('.letter-editor-surface')).toHaveAttribute(
		'data-paper',
		fixture.paper
	);
	const pdf = await downloadBytes(draft.getByRole('button', { name: 'PDF', exact: true }));
	const document = await PDFDocument.load(pdf);
	expect(document.getPageCount()).toBe(1);
	expect(document.getPage(0).getSize()).toEqual({
		width: fixture.pdfSize[0],
		height: fixture.pdfSize[1]
	});
	const { text } = await extractText(new Uint8Array(pdf), { mergePages: true });
	const pdfText = text.replace(/\s+/g, ' ');

	const docx = await downloadBytes(draft.getByRole('button', { name: 'DOCX', exact: true }));
	const archive = await JSZip.loadAsync(docx);
	const xml = await archive.file('word/document.xml')?.async('string');
	expect(xml).toBeDefined();
	expect(xml).toMatch(
		new RegExp(`<w:pgSz\\b[^>]*w:w="${fixture.docxSize[0]}"[^>]*w:h="${fixture.docxSize[1]}"`)
	);
	for (const phrase of expectedText) {
		expect(pdfText).toContain(phrase);
		expect(xml).toContain(phrase);
	}
}

for (const fixture of cases) {
	test(`Manual drafts retain ${fixture.name} through edits and reopening`, async ({ page }) => {
		await page.goto('/setup/ai', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /Manual only/i }).click();
		await page.getByRole('button', { name: 'Enter studio' }).click();
		await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });

		const appId = 'e2e-generate-app';
		await page.evaluate(
			({ appId, fixture }) => {
				const at = '2026-11-01T00:00:00.000Z';
				localStorage.setItem(
					'intro-profile-v1',
					JSON.stringify({
						id: 'e2e-profile',
						updatedAt: at,
						identity: { fullName: 'Jane Doe', headline: fixture.title, email: 'jane@example.com' },
						summary: fixture.summary,
						experience: [
							{
								id: 'e1',
								title: fixture.title,
								company: 'Example Works',
								start: '2020',
								end: '2024',
								bullets: [fixture.bullet]
							}
						],
						education: [],
						skills: ['TypeScript'],
						languages: [],
						links: [],
						rawSources: [],
						needsUserInput: []
					})
				);
				localStorage.setItem(
					'intro-applications-v1',
					JSON.stringify([
						{
							id: appId,
							createdAt: at,
							updatedAt: at,
							profileId: 'e2e-profile',
							label: `${fixture.title} · Acme Cloud`,
							job: {
								source: 'paste',
								rawText: fixture.posting,
								companyName: 'Acme Cloud',
								jobTitle: fixture.title,
								keywords: ['TypeScript']
							},
							companyFacts: [],
							outputs: ['cv', 'letter'],
							status: 'ready_to_generate',
							lang: fixture.lang,
							templateId: fixture.cvTemplateId,
							letterTemplateId: fixture.letterTemplateId
						}
					])
				);
			},
			{ appId, fixture }
		);

		await page.goto(`/app/applications/${appId}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^Generate CV$/i }).click();
		await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(1);
		await page.getByRole('button', { name: /^Generate letter$/i }).click();
		await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(2);
		await expect(page.getByRole('heading', { name: /Refine and download/i })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Print', exact: true })).toHaveCount(2);

		const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
		const letter = page
			.getByRole('heading', { name: 'Letter draft', exact: true })
			.locator('../..');
		const cvText = ['Jane Doe', 'Example Works', fixture.bullet, 'TypeScript', '2020 – 2024'];
		const letterText = ['Jane Doe', fixture.title, 'Acme Cloud'];
		await inspectDraft(cv, fixture, cvText);
		await inspectDraft(letter, fixture, letterText);

		for (const draft of [cv, letter]) {
			const lastParagraph = draft.locator('.tiptap p').last();
			await lastParagraph.click();
			await lastParagraph.press('End');
			await page.keyboard.press('Enter');
			await page.keyboard.insertText(fixture.edit);
		}
		await expect
			.poll(() =>
				page.evaluate((edit) => {
					const [saved] = JSON.parse(localStorage.getItem('intro-applications-v1') ?? '[]');
					return [saved?.cvHtml?.includes(edit), saved?.letterHtml?.includes(edit)];
				}, fixture.edit)
			)
			.toEqual([true, true]);

		// A picker change applies to the next generation. It cannot reformat either saved draft.
		for (const name of [fixture.nextCv, fixture.nextLetter]) {
			await page.getByRole('option', { name, exact: true }).click();
			await page.getByRole('dialog').getByRole('button', { name: 'Select model' }).click();
		}
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.getByRole('option', { name: fixture.nextCv, exact: true })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(
			page.getByRole('option', { name: fixture.nextLetter, exact: true })
		).toHaveAttribute('aria-selected', 'true');
		if (fixture.lang === 'en') {
			await expect(cv.locator('.doc-role .doc-dates')).toHaveText('2020 – 2024');
		}
		await inspectDraft(cv, fixture, [...cvText, fixture.edit]);
		await inspectDraft(letter, fixture, [...letterText, fixture.edit]);
	});
}
