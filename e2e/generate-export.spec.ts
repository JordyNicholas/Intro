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
		posting: 'Acme Cloud is hiring a Platform Engineer to build data platforms with TypeScript.',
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
		posting:
			'A Acme Cloud busca Engenheira de Plataforma para desenvolver sistemas com TypeScript.',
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
	test(`Manual CV and cover letter download valid ${fixture.name} documents`, async ({ page }) => {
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
		await inspectDraft(cv, fixture, ['Jane Doe', 'Example Works', fixture.bullet, 'TypeScript']);
		await inspectDraft(letter, fixture, ['Jane Doe', fixture.title, 'Acme Cloud']);
	});
}
