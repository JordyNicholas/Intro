import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { extractText } from 'unpdf';
import { reviewFit } from './fit-review-helpers';
import { CURATED_TEMPLATES } from '../src/lib/domain/template';

// One real Manual journey per template and locale. Only the fixture is synthetic.
test.use({ baseURL: 'http://127.0.0.1:4318' });

const models = [
	{
		name: 'Harvard College',
		id: 'harvard-college',
		paper: 'letter',
		en: ['Education', 'Experience', 'Skills'],
		pt: ['Formação', 'Experiência', 'Competências']
	},
	{
		name: 'Oxford Traditional',
		id: 'oxford-traditional',
		paper: 'a4',
		en: ['Education', 'Experience', 'Skills and Interests', 'Languages'],
		pt: ['Formação', 'Experiência', 'Competências', 'Idiomas']
	},
	{
		name: 'Stanford Career',
		id: 'stanford-career',
		paper: 'letter',
		en: ['Objective', 'Education', 'Experience', 'Skills'],
		pt: ['Resumo', 'Formação', 'Experiência', 'Competências']
	},
	{
		name: 'Yale OCS',
		id: 'yale-ocs',
		paper: 'letter',
		en: ['Experience', 'Education', 'Skills'],
		pt: ['Experiência', 'Formação', 'Competências']
	},
	{
		name: 'Europass-inspired',
		id: 'europass',
		paper: 'a4',
		en: [
			'Work Experience',
			'Education and Training',
			'Language Skills',
			'Personal Skills',
			'Additional Information'
		],
		pt: ['Experiência', 'Formação', 'Idiomas', 'Competências', 'Links']
	},
	{
		name: 'Currículo Estratégico (BR)',
		id: 'br-estrategico',
		paper: 'a4',
		en: ['Summary', 'Experience', 'Education', 'Skills', 'Languages'],
		pt: ['Resumo', 'Experiência', 'Educação', 'Habilidades', 'Idiomas']
	}
] as const;

test('covers every curated CV model', () => {
	expect(models.map((model) => model.id).sort()).toEqual(
		CURATED_TEMPLATES.filter((model) => model.kind === 'curated')
			.map((model) => model.id)
			.sort()
	);
});

const name = 'Ana Example';
const employer = 'Blue Workshop';
const school = 'Example Technical Institute';
const unsupported = 'Kubernetes';
const appsKey = 'intro-applications-v1';
const github = 'github.com/ana-example';

const cases = [
	{
		lang: 'en',
		title: 'Platform Engineer',
		city: 'Portland, OR',
		summary: 'Builds reliable APIs for the operations team and maintains them in production.',
		proof:
			'Built a TypeScript API for the operations team and reduced the wait from 12 to 4 minutes.',
		headings: ['Summary', 'Experience', 'Education', 'Skills', 'Languages'],
		language: 'English: C1',
		paste: 'Job description (paste fallback)',
		posting:
			'Job title: Platform Engineer\nCompany: Sample Data Cooperative\nRequirements\nTypeScript\nKubernetes',
		next: 'Next',
		more: 'Continue',
		create: 'Create application',
		selectLang: 'English',
		generate: 'Generate CV'
	},
	{
		lang: 'pt',
		title: 'Engenheira de Plataforma',
		city: 'Serra, ES, Brasil',
		summary: 'Desenvolveu e manteve APIs para a equipe de operações em produção.',
		proof:
			'Desenvolveu uma API em TypeScript para a equipe e reduziu a espera de 12 para 4 minutos.',
		headings: ['Resumo', 'Experiência', 'Formação', 'Competências', 'Idiomas'],
		language: 'Inglês: C1',
		paste: 'Descrição da vaga (cole se a URL falhar)',
		posting:
			'Título da vaga: Platform Engineer\nEmpresa: Sample Data Cooperative\nRequisitos\nTypeScript\nKubernetes',
		next: 'Próximo',
		more: 'Continuar',
		create: 'Criar candidatura',
		selectLang: 'Português',
		generate: 'Gerar CV'
	}
] as const;

async function fixturePdf(c: (typeof cases)[number]) {
	const [summary, experience, education, skills, languages] = c.headings;
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const page = doc.addPage();
	const lines = [
		name,
		`${c.title} | Backend: TypeScript, Node.js, PostgreSQL`,
		`ana@example.com | ${github}`,
		c.city,
		summary,
		c.summary,
		experience,
		c.title,
		`${employer} | ${c.city} | Jan 2022 - Jan 2025`,
		`- ${c.proof}`,
		education,
		c.lang === 'en' ? 'Bachelor of Computer Engineering' : 'Engenharia da Computação',
		`${school} | Jan 2018 - Jan 2021`,
		skills,
		'TypeScript, Node.js, PostgreSQL',
		languages,
		c.language
	];
	lines.forEach((line, i) => page.drawText(line, { x: 34, y: 790 - i * 17, size: 10, font }));
	return Buffer.from(await doc.save());
}

const compact = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

function verifyOrder(text: string, values: readonly string[]) {
	let at = 0;
	for (const value of values) {
		const match = text.indexOf(compact(value), at);
		expect(match, `Expected ${value} after the previous block`).toBeGreaterThanOrEqual(at);
		at = match + compact(value).length;
	}
}

async function currentApplication(page: Page) {
	return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]')[0], appsKey);
}

async function artifact(page: Page, format: 'PDF' | 'DOCX') {
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: format, exact: true }).click()
	]);
	return readFile(await download.path());
}

for (const model of models) {
	test.describe(model.name, () => {
		for (const c of cases) {
			test(`${c.lang}: import → Fit → Draft → reopen → PDF/DOCX`, async ({ page }) => {
				await page.addInitScript((lang) => {
					localStorage.setItem('intro-studio-lang-v1', lang);
					localStorage.setItem(
						'intro-ai-connection-v1',
						JSON.stringify({
							kind: 'manual',
							provider: 'manual',
							status: 'manual'
						})
					);
				}, c.lang);
				await test.step('Import the original PDF through Profile Review', async () => {
					await page.goto('/app/profile', { waitUntil: 'networkidle' });
					const response = page.waitForResponse('**/api/profile/ingest-file');
					await page
						.locator('input[type=file]')
						.first()
						.setInputFiles({
							name: 'synthetic.pdf',
							mimeType: 'application/pdf',
							buffer: await fixturePdf(c)
						});
					expect((await response).ok()).toBe(true);
					await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
					const profile = await page.evaluate(
						(lang) => JSON.parse(localStorage.getItem('intro-profile-v1:' + lang) ?? 'null'),
						c.lang
					);
					expect(profile.identity.location).toBe(c.city);
					expect(profile.experience).toEqual([
						expect.objectContaining({
							company: employer,
							title: c.title,
							start: 'Jan 2022',
							end: 'Jan 2025',
							bullets: [c.proof]
						})
					]);
					expect(profile.education).toEqual([expect.objectContaining({ school })]);
				});

				await test.step('Paste the job and choose this model in the wizard', async () => {
					await page.goto('/app/applications/new', { waitUntil: 'networkidle' });
					await page.getByRole('textbox', { name: c.paste, exact: true }).fill(c.posting);
					await page.getByRole('button', { name: c.next, exact: true }).click();
					await page.getByRole('checkbox', { name: 'CV', exact: true }).check();
					await page.getByRole('button', { name: c.more, exact: true }).click();
					await page.getByRole('option', { name: model.name, exact: true }).click();
					await page.getByRole('button', { name: c.selectLang, exact: true }).click();
					await page.getByRole('button', { name: c.create, exact: true }).click();
					await expect(page).toHaveURL(/\/app\/applications\/(?!new)[^/]+/);
					expect(await currentApplication(page)).toMatchObject({
						templateId: model.id,
						lang: c.lang,
						job: { source: 'paste' }
					});
				});

				await test.step('Complete Fit before drafting and acknowledge the unsupported skill', async () => {
					const generate = page.getByRole('button', { name: c.generate, exact: true });
					await expect(generate).toHaveCount(0);
					const review = page.getByRole('button', { name: /^(Review Fit|Revisar aderência)$/ });
					if (await review.isVisible()) await review.click();
					const gap = page.getByRole('combobox', { name: /Kubernetes/i });
					await expect(gap).toBeVisible();
					await expect(gap.locator('option[value="supported"]')).toHaveCount(0);
					await reviewFit(page, false);
					await expect(generate).toBeVisible();
					const [response] = await Promise.all([
						page.waitForResponse('**/api/generate/cv'),
						generate.click()
					]);
					expect(await response.json()).toMatchObject({
						ok: true,
						via: 'deterministic',
						templateId: model.id,
						lang: c.lang
					});
				});

				await test.step('Edit, save, reopen and inspect the exported documents', async () => {
					const editor = page.locator('.letter-editor-surface');
					await expect(editor).toHaveAttribute('data-paper', model.paper);
					const marker = c.lang === 'en' ? 'Experience reviewed.' : 'Experiência revisada.';
					const content = editor.locator('.tiptap');
					await content.locator('p').last().click();
					await page.keyboard.press('Control+End');
					await page.keyboard.press('Enter');
					await page.keyboard.insertText(marker);
					await expect.poll(async () => (await currentApplication(page)).cvHtml).toContain(marker);
					const before = await currentApplication(page);
					await page.reload({ waitUntil: 'networkidle' });
					await expect(editor).toHaveAttribute('data-paper', model.paper);
					expect((await currentApplication(page)).cvHtml).toBe(before.cvHtml);

					const pdf = await artifact(page, 'PDF');
					const book = await PDFDocument.load(pdf);
					expect(book.getPageCount()).toBe(1);
					expect(book.getPage(0).getWidth()).toBeCloseTo(model.paper === 'a4' ? 595.28 : 612, 1);
					expect(book.getPage(0).getHeight()).toBeCloseTo(model.paper === 'a4' ? 841.89 : 792, 1);
					const { text: pdfText } = await extractText(new Uint8Array(pdf), { mergePages: true });

					const archive = await JSZip.loadAsync(await artifact(page, 'DOCX'));
					const xml = await archive.file('word/document.xml')!.async('string');
					const size = xml.match(/<w:pgSz\b[^>]*>/)?.[0];
					expect(size).toContain(model.paper === 'a4' ? 'w:w="11906"' : 'w:w="12240"');
					expect(size).toContain(model.paper === 'a4' ? 'w:h="16838"' : 'w:h="15840"');
					expect(xml).toContain('<w:numPr>');
					const docxText = [...xml.matchAll(/<w:t\b[^>]*>(.*?)<\/w:t>/g)]
						.map((m) => m[1])
						.join(' ');
					for (const output of [pdfText, docxText]) {
						const text = compact(output).replace(/&amp;/g, '&');
						expect(text).toContain(compact(name));
						expect(text).toContain(compact(c.city));
						expect(text).toContain(compact(school));
						expect(text).toContain(compact(marker));
						expect(text).not.toContain(compact(unsupported));
						verifyOrder(text, model[c.lang]);
						verifyOrder(text, [employer, c.proof]);
					}
				});

				if (model.id === 'harvard-college' && c.lang === 'en') {
					await test.step('Block an edited overflow without replacing or truncating the draft', async () => {
						const before = await currentApplication(page);
						await page.evaluate(
							({ key, longHtml }) => {
								const [record, ...others] = JSON.parse(localStorage.getItem(key) ?? '[]');
								localStorage.setItem(
									key,
									JSON.stringify([{ ...record, cvHtml: longHtml }, ...others])
								);
							},
							{
								key: appsKey,
								longHtml:
									before.cvHtml.replace(/<\/div>\s*$/, '') +
									'<p>Follow-up notes for the existing experience in this CV.</p>'.repeat(110) +
									'</div>'
							}
						);
						await page.reload({ waitUntil: 'networkidle' });
						const oversized = (await currentApplication(page)).cvHtml;
						let downloaded = false;
						page.on('download', () => {
							downloaded = true;
						});
						await page.getByRole('button', { name: 'PDF', exact: true }).click();
						await expect(
							page.getByRole('alert').filter({ hasText: 'Export requires two or fewer' })
						).toBeVisible();
						expect((await currentApplication(page)).cvHtml).toBe(oversized);
						expect(downloaded).toBe(false);
					});
				}
			});
		}
	});
}
