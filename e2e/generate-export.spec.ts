import { reviewFit } from './fit-review-helpers';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect, test, type Locator, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { extractText } from 'unpdf';

// Use the built app so first-click downloads do not depend on Vite dev pre-bundling.
test.use({ baseURL: 'http://127.0.0.1:4318' });

const replayModel = 'intro-artifact-replay-v1';
const postingOnlySkill = 'Kubernetes';
const unsupportedMetric = '73%';
const portfolio = 'https://example.com/portfolio';

const cases = [
	{
		name: 'English US Letter',
		lang: 'en',
		cvTemplateId: 'harvard-college',
		letterTemplateId: 'harvard-mcs',
		title: 'Platform Engineer',
		summary: 'Builds reliable platforms.',
		bullet: 'Shipped the billing API',
		signoff: 'Sincerely,',
		edit: 'Reviewed the application.',
		nextCv: 'Currículo Estratégico (BR)',
		nextLetter: 'Carta Formal (BR)',
		posting: 'Acme Cloud is hiring a Platform Engineer to build data platforms with TypeScript.',
		companyFact: 'Acme Cloud reduced returns by 43% across regional retailers.',
		borrowedCompanyResult: 'I reduced returns by 43%.',
		cvRewrite: 'Shipped the API for billing',
		assistedLetter: [
			'I am applying to Acme Cloud for the Platform Engineer role.',
			'At Example Works, I shipped the billing API.',
			`I reduced operating costs by ${unsupportedMetric} at Example Works.`,
			'Thank you for considering my application.'
		],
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
		signoff: 'Atenciosamente,',
		edit: 'Revisei a candidatura.',
		nextCv: 'Harvard College',
		nextLetter: 'Harvard MCS',
		posting:
			'A Acme Cloud busca Engenheira de Plataforma para desenvolver sistemas com TypeScript.',
		companyFact: 'A Acme Cloud reduziu as devoluções em 43% entre varejistas regionais.',
		borrowedCompanyResult: 'Reduzi as devoluções em 43%.',
		cvRewrite: 'Desenvolveu a API para faturamento',
		assistedLetter: [
			'Candidato-me à vaga de Engenheira de Plataforma na Acme Cloud.',
			'Na Example Works, desenvolvi a API de faturamento.',
			`Reduzi os custos operacionais em ${unsupportedMetric} na Example Works.`,
			'Agradeço pela consideração da minha candidatura.'
		],
		paper: 'a4',
		pdfSize: [595.28, 841.89],
		docxSize: [11906, 16838]
	}
] as const;

type Fixture = (typeof cases)[number];

async function startProviderReplay(
	fixture: Fixture,
	bullet = `${fixture.bullet}.`,
	letterParagraphs?: string[],
	validCv = false
) {
	const role =
		fixture.lang === 'en' ? `${fixture.title} · Example Works` : `Example Works\n${fixture.title}`;
	const replies = [
		{
			instruction: 'STEP: Build a company briefing',
			step: 'brief_company',
			body: { factRefs: ['company_fact:1'] }
		},
		{
			instruction: 'STEP: Tailor a CV',
			step: 'tailor_cv',
			body: {
				headerLines: ['Jane Doe', fixture.title, 'jane@example.com'],
				sections: validCv
					? [{ id: 'skills', content: 'TypeScript' }]
					: [
							{
								id: 'experience',
								content: `${role}\n2020 – 2024\n- ${bullet}`,
								claims: [{ text: bullet, supported: true, sourceRef: 'experience[0]' }]
							},
							{
								id: 'skills',
								content: `TypeScript\n${postingOnlySkill}`,
								claims: [{ text: postingOnlySkill, supported: true, sourceRef: 'skills[0]' }]
							}
						]
			}
		},
		{
			instruction: 'STEP: Tailor a cover letter',
			step: 'tailor_letter',
			body: {
				paragraphs: letterParagraphs ?? [
					fixture.assistedLetter[0],
					`${fixture.assistedLetter[1]} ${fixture.borrowedCompanyResult}`,
					fixture.assistedLetter[2],
					fixture.companyFact
				]
			}
		}
	];
	const calls: string[] = [];
	const server = createServer(async (request, response) => {
		if (request.method !== 'POST' || request.url !== '/api/chat') {
			response.writeHead(404).end();
			return;
		}
		let body = '';
		for await (const chunk of request.setEncoding('utf8')) body += chunk;
		try {
			const { model, messages } = JSON.parse(body) as {
				model: string;
				messages: { role: string; content: string }[];
			};
			const system = messages.find((message) => message.role === 'system')?.content ?? '';
			const reply = replies.find(({ instruction }) => system.includes(instruction));
			calls.push(reply?.step ?? 'unexpected');
			if (model === replayModel && reply) {
				response.writeHead(200, { 'content-type': 'application/json' });
				response.end(JSON.stringify({ message: { content: JSON.stringify(reply.body) } }));
				return;
			}
		} catch {
			calls.push('invalid');
		}
		response.writeHead(400).end('Unexpected replay request');
	});
	server.listen(0, '127.0.0.1');
	await once(server, 'listening');
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('Replay listener needs a TCP port');
	return { endpoint: `http://127.0.0.1:${address.port}`, calls, close: () => server.close() };
}

async function downloadBytes(button: Locator): Promise<Buffer> {
	const [download] = await Promise.all([button.page().waitForEvent('download'), button.click()]);
	return readFile(await download.path());
}

async function inspectDraft(
	draft: Locator,
	fixture: Fixture,
	expectedText: string[],
	excludedText: string[] = []
) {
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
	const entry = archive.file('word/document.xml');
	expect(entry).not.toBeNull();
	const xml = await entry!.async('string');
	expect(xml).toMatch(
		new RegExp(`<w:pgSz\\b[^>]*w:w="${fixture.docxSize[0]}"[^>]*w:h="${fixture.docxSize[1]}"`)
	);
	for (const phrase of expectedText) {
		expect(pdfText).toContain(phrase);
		expect(xml).toContain(phrase);
	}
	for (const phrase of excludedText) {
		expect(pdfText).not.toContain(phrase);
		expect(xml).not.toContain(phrase);
	}
	return { xml, pdf: document, pdfText };
}

function docxParagraphWith(xml: string, text: string) {
	const paragraphs = xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
	return paragraphs.find((paragraph) => paragraph.includes(text));
}

function expectUsCvDateAlignment(xml: string) {
	const role = docxParagraphWith(xml, 'Example Works');
	// US Letter (12240 twips) with 1080-twip margins on both sides.
	expect(role).toMatch(/<w:tab\b(?=[^>]*w:val="right")(?=[^>]*w:pos="10080")[^>]*\/>/);
	expect(role).toMatch(/<w:tab\/>[\s\S]*?2020 – 2024/);
}

function expectLetterSignoff(xml: string, signoff: string) {
	const paragraph = docxParagraphWith(xml, signoff);
	expect(paragraph).toContain('<w:keepLines/>');
	expect(paragraph).toMatch(/<w:br\/>[\s\S]*?Jane Doe/);
}

function expectContactLinks(
	{ xml, pdf }: Awaited<ReturnType<typeof inspectDraft>>,
	...labels: string[]
) {
	const links = xml.match(/<w:hyperlink\b[^>]*>[\s\S]*?<\/w:hyperlink>/g) ?? [];
	const pdfTargets = pdf
		.getPages()
		.flatMap((page) =>
			(page.node.Annots()?.asArray() ?? []).map((ref) =>
				pdf.context
					.lookup(ref, PDFDict)
					.lookup(PDFName.of('A'), PDFDict)
					.lookup(PDFName.of('URI'), PDFString)
					.decodeText()
			)
		);
	for (const label of labels) {
		expect(links.some((link) => link.includes(`>${label}</w:t>`))).toBe(true);
		expect(pdfTargets).toContain(label.startsWith('https://') ? label : `mailto:${label}`);
	}
}

async function openDesk(
	page: Page,
	fixture: Fixture,
	endpoint?: string,
	posting = fixture.posting as string,
	outputs: ('cv' | 'letter')[] = ['cv', 'letter'],
	studioLang: 'en' | 'pt' = 'en',
	beforeReview?: () => Promise<void>
) {
	await page.goto('/setup/ai', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /Manual only/i }).click();
	await page.getByRole('button', { name: 'Enter studio' }).click();
	await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });

	const appId = 'e2e-generate-app';
	await page.evaluate(
		({
			appId,
			fixture,
			endpoint,
			posting,
			postingOnlySkill,
			replayModel,
			portfolio,
			outputs,
			studioLang
		}) => {
			const at = '2026-11-01T00:00:00.000Z';
			localStorage.setItem('intro-studio-lang-v1', studioLang);
			if (endpoint) {
				localStorage.setItem(
					'intro-ai-connection-v1',
					JSON.stringify({
						kind: 'local',
						provider: 'ollama',
						model: replayModel,
						endpoint,
						status: 'ready'
					})
				);
			}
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
					links: [portfolio],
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
							rawText: endpoint ? `${posting}\n- ${postingOnlySkill}` : posting,
							companyName: 'Acme Cloud',
							jobTitle: fixture.title,
							keywords: endpoint ? ['TypeScript', postingOnlySkill] : ['TypeScript']
						},
						companyFacts: endpoint
							? [
									{
										id: 'f1',
										claim: fixture.companyFact,
										sourceType: 'user_notes',
										status: 'approved'
									}
								]
							: [],
						outputs,
						status: 'ready_to_generate',
						lang: fixture.lang,
						templateId: fixture.cvTemplateId,
						letterTemplateId: fixture.letterTemplateId
					}
				])
			);
		},
		{
			appId,
			fixture,
			endpoint,
			posting,
			postingOnlySkill,
			replayModel,
			portfolio,
			outputs,
			studioLang
		}
	);

	await page.goto(`/app/applications/${appId}`, { waitUntil: 'networkidle' });
	await beforeReview?.();
	await reviewFit(page);
}

function draftPanels(page: Page) {
	return {
		cv: page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..'),
		letter: page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..')
	};
}

for (const fixture of cases) {
	test(`draft save reports a storage failure and retries on ${fixture.name}`, async ({ page }) => {
		const pt = fixture.lang === 'pt';
		const copy = pt
			? {
					generate: 'Gerar carta',
					saved: 'Salvo neste dispositivo',
					failed: 'As alterações não foram salvas.',
					retry: 'Tentar salvar novamente',
					back: '← Candidaturas'
				}
			: {
					generate: 'Generate letter',
					saved: 'Saved on this device',
					failed: 'Changes are not saved.',
					retry: 'Retry save',
					back: '← Applications'
				};
		await page.setViewportSize({ width: pt ? 320 : 390, height: 844 });
		await openDesk(page, fixture, undefined, fixture.posting, ['letter'], fixture.lang);
		await page.getByRole('button', { name: copy.generate, exact: true }).click();
		const editor = page.locator('#letter-draft-pane .tiptap');
		await expect(editor).toBeVisible();
		const status = page.locator('[data-draft-save-state]');
		await expect(status).toHaveText(copy.saved);
		await page.evaluate(() => {
			const set = Storage.prototype.setItem;
			let blocked = true;
			document.addEventListener('restore-test-storage', () => (blocked = false), { once: true });
			Storage.prototype.setItem = function (key, value) {
				if (blocked && key === 'intro-applications-v1') {
					throw new DOMException('Synthetic full device storage', 'QuotaExceededError');
				}
				set.call(this, key, value);
			};
			const states: string[] = [];
			const node = document.querySelector('[data-draft-save-state]')!;
			new MutationObserver(() =>
				states.push(node.getAttribute('data-draft-save-state') ?? '')
			).observe(node, { attributes: true, attributeFilter: ['data-draft-save-state'] });
			document.addEventListener(
				'snapshot-test-save-state',
				() => {
					document.body.dataset.testSaveStates = states.join(',');
				},
				{ once: true }
			);
		});
		await editor.locator('p').last().click();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await page.keyboard.insertText(fixture.edit);
		await expect(status).toContainText(copy.failed);
		await expect(editor).toContainText(fixture.edit);
		expect(
			await page.evaluate((edit) => {
				document.dispatchEvent(new Event('snapshot-test-save-state'));
				return [
					document.body.dataset.testSaveStates?.split(',').includes('pending'),
					localStorage.getItem('intro-applications-v1')?.includes(edit)
				];
			}, fixture.edit)
		).toEqual([true, false]);
		const confirm = page.waitForEvent('dialog').then(async (dialog) => {
			expect(dialog.type()).toBe('confirm');
			await dialog.dismiss();
		});
		await page.getByRole('link', { name: copy.back, exact: true }).click();
		await confirm;
		await expect(page).toHaveURL(/app\/applications\/e2e-generate-app$/);
		await page.evaluate(() => document.dispatchEvent(new Event('restore-test-storage')));
		const retry = page.getByRole('button', { name: copy.retry });
		await retry.focus();
		await page.keyboard.press('Enter');
		await expect(status).toHaveText(copy.saved);
		await expect(status).toBeFocused();
		await page.reload();
		await expect(editor).toContainText(fixture.edit);
	});
}

test('compact desk switches papers without losing an edit or its export', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openDesk(page, cases[0]);

	const chooser = page.getByRole('group', { name: 'Choose a draft' });
	const showCv = chooser.getByRole('button', { name: 'CV', exact: true });
	const showLetter = chooser.getByRole('button', { name: 'Cover letter', exact: true });
	const cv = page.locator('#cv-draft-pane');
	const letter = page.locator('#letter-draft-pane');
	await expect(showCv).toHaveAttribute('aria-pressed', 'true');
	await expect(letter).toBeHidden();

	await page.getByRole('button', { name: /^Generate CV$/i }).click();
	await expect(cv.getByRole('button', { name: 'PDF', exact: true })).toBeVisible();
	const lastParagraph = cv.locator('.tiptap p').last();
	await lastParagraph.click();
	await lastParagraph.press('End');
	await page.keyboard.press('Enter');
	await page.keyboard.insertText(cases[0].edit);

	await page.getByRole('button', { name: /^Generate letter$/i }).click();
	await expect(showLetter).toHaveAttribute('aria-pressed', 'true');
	await expect(cv).toBeHidden();
	await expect(letter.getByRole('button', { name: 'PDF', exact: true })).toBeVisible();

	// The inactive panel is outside both the visible and accessible layouts.
	await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(1);
	await showCv.press('Enter');
	await expect(showCv).toBeFocused();
	await expect(letter).toBeHidden();
	await expect(cv.locator('.tiptap')).toContainText(cases[0].edit);
	await inspectDraft(cv, cases[0], [cases[0].edit]);

	await page.getByRole('button', { name: 'Company context', exact: true }).click();
	await expect(chooser).toBeHidden();
	await page.getByRole('button', { name: 'Draft', exact: true }).click();
	await expect(showCv).toHaveAttribute('aria-pressed', 'true');

	await page.setViewportSize({ width: 1024, height: 800 });
	await expect(letter).toBeHidden();
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(chooser).toBeHidden();
	await expect(cv).toBeVisible();
	await expect(letter).toBeVisible();
});

for (const document of ['cv', 'letter'] as const) {
	test(`compact desk opens a ${document}-only application without a chooser`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 780 });
		await openDesk(page, cases[0], undefined, cases[0].posting, [document]);
		await expect(page.getByRole('group', { name: 'Choose a draft' })).toHaveCount(0);
		await expect(page.locator(`#${document}-draft-pane`)).toBeVisible();
		await expect(page.locator(`#${document === 'cv' ? 'letter' : 'cv'}-draft-pane`)).toHaveCount(0);
	});
}

test('narrow Portuguese desk reaches the active paper and its evidence by keyboard', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 780 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const fixture = cases[1];
	await openDesk(
		page,
		fixture,
		undefined,
		fixture.posting + '\n\nRequisitos:\n- TypeScript',
		['cv', 'letter'],
		'pt'
	);
	await page.getByRole('button', { name: 'Gerar carta', exact: true }).click();
	const letter = page.locator('#letter-draft-pane');
	const letterHeading = letter.getByRole('heading', { name: 'Rascunho da carta' });
	const evidence = letter.locator('[data-draft-evidence]');
	const disclosure = evidence.locator('summary');
	await expect(disclosure).toHaveText('Evidências no perfil e no rascunho');
	await expect(evidence).not.toHaveAttribute('open');
	await expect(page.locator('#cv-draft-pane')).toBeHidden();
	await expect(letter.locator('.tiptap')).toBeVisible();

	await page.getByRole('button', { name: 'Contexto da empresa', exact: true }).press('Enter');
	await expect(page.getByRole('heading', { name: 'Fatos da empresa' })).toBeFocused();
	await expect(evidence).toBeHidden();
	await page.getByRole('button', { name: 'Rascunho', exact: true }).press('Enter');
	await expect(letterHeading).toBeFocused();
	expect(
		await page.locator('#desk-documents').evaluate((el) => getComputedStyle(el).animationName)
	).toBe('none');

	await page.keyboard.press('Tab'); // DOCX
	await page.keyboard.press('Tab'); // PDF
	await page.keyboard.press('Tab'); // Print
	await page.keyboard.press('Tab'); // Evidence, before entering the editor
	await expect(disclosure).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(evidence.locator('[data-draft-requirement="TypeScript"]')).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(disclosure).toBeFocused();
	await expect(evidence).not.toHaveAttribute('open');
	await page.keyboard.press('Tab');
	await expect(letter.locator('.tiptap')).toBeFocused();
});

test('distinguishes the same profile evidence from CV and letter wording', async ({ page }) => {
	const fixture = cases[0];
	await openDesk(page, fixture, undefined, `${fixture.posting}\n\nRequirements:\n- TypeScript`);
	await page.getByRole('button', { name: /^Generate CV$/i }).click();
	await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(1);
	await page.getByRole('button', { name: /^Generate letter$/i }).click();
	await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(2);
	const { cv, letter } = draftPanels(page);
	for (const panel of [cv, letter]) {
		await panel.getByText('Profile and draft evidence').click();
		await expect(
			panel.locator('[data-draft-requirement="TypeScript"] [data-profile-evidence]')
		).toHaveText('Profile: Covered');
	}
	await expect(cv.locator('[data-draft-requirement="TypeScript"] [data-draft-mention]')).toHaveText(
		'Draft: Mentioned'
	);
	await expect(
		letter.locator('[data-draft-requirement="TypeScript"] [data-draft-mention]')
	).toHaveText('Draft: No mention found');
});

for (const fixture of cases) {
	test(`Manual drafts retain ${fixture.name} through edits and reopening`, async ({ page }) => {
		await openDesk(page, fixture);
		await page.getByRole('button', { name: /^Generate CV$/i }).click();
		await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(1);
		await page.getByRole('button', { name: /^Generate letter$/i }).click();
		await expect(page.getByRole('button', { name: 'PDF', exact: true })).toHaveCount(2);
		await expect(page.getByRole('heading', { name: /Refine and download/i })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Print', exact: true })).toHaveCount(2);

		const { cv, letter } = draftPanels(page);
		const cvText = ['Jane Doe', 'Example Works', fixture.bullet, 'TypeScript', '2020 – 2024'];
		const letterText = ['Jane Doe', fixture.title, 'Acme Cloud', fixture.signoff];
		const initialCv = await inspectDraft(cv, fixture, cvText);
		expectContactLinks(initialCv, 'jane@example.com');
		expect(docxParagraphWith(initialCv.xml, fixture.bullet)).toContain('<w:numPr>');
		expect(docxParagraphWith(initialCv.xml, 'Example Works')).toContain('<w:keepNext/>');
		if (fixture.lang === 'en') expectUsCvDateAlignment(initialCv.xml);
		const initialLetter = await inspectDraft(letter, fixture, letterText);
		expectContactLinks(initialLetter, 'jane@example.com', portfolio);
		expectLetterSignoff(initialLetter.xml, fixture.signoff);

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
		const reopenedCv = await inspectDraft(cv, fixture, [...cvText, fixture.edit]);
		expectContactLinks(reopenedCv, 'jane@example.com');
		expect(docxParagraphWith(reopenedCv.xml, fixture.bullet)).toContain('<w:numPr>');
		expect(docxParagraphWith(reopenedCv.xml, 'Example Works')).toContain('<w:keepNext/>');
		if (fixture.lang === 'en') expectUsCvDateAlignment(reopenedCv.xml);
		const reopenedLetter = await inspectDraft(letter, fixture, [...letterText, fixture.edit]);
		expectContactLinks(reopenedLetter, 'jane@example.com', portfolio);
		expectLetterSignoff(reopenedLetter.xml, fixture.signoff);
	});

	test(`Provider replay labels rejected ${fixture.name} CV as fallback and preserves both downloads`, async ({
		page
	}, testInfo) => {
		const replay = await startProviderReplay(fixture);
		try {
			await openDesk(page, fixture, replay.endpoint);
			const traces = [];
			let briefingFingerprint: string | undefined;
			for (const [kind, button] of [
				['cv', 'Generate CV'],
				['letter', 'Generate letter']
			] as const) {
				const [response] = await Promise.all([
					page.waitForResponse((res) => new URL(res.url()).pathname === `/api/generate/${kind}`),
					page.getByRole('button', { name: button, exact: true }).click()
				]);
				expect(response.ok()).toBe(true);
				const { trace, via, lang, status, companyBriefing, sections, fallbackReason } =
					await response.json();
				expect(companyBriefing?.sourceFactIds).toEqual(['f1']);
				expect(companyBriefing?.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/);
				if (kind === 'cv') briefingFingerprint = companyBriefing.sourceFingerprint;
				else expect(companyBriefing.sourceFingerprint).toBe(briefingFingerprint);
				expect(companyBriefing?.summary).toContain(fixture.companyFact);
				expect({ via, lang, source: status?.source, briefing: companyBriefing?.via }).toEqual({
					via: kind === 'cv' ? 'deterministic' : 'llm',
					lang: fixture.lang,
					source: kind === 'cv' ? 'fallback' : 'llm',
					briefing: 'llm'
				});
				expect(trace).toMatchObject({
					step: `tailor_${kind}`,
					providerId: 'ollama',
					promptVersion: expect.stringMatching(/^\d+$/),
					promptHash: expect.stringMatching(/^[a-f0-9]{8}$/)
				});
				const warnings = status.warnings.map(({ kind }: { kind: string }) => kind);
				expect(warnings).toContain('unsupported_claim');
				expect(warnings).not.toContain('lang_mismatch');
				if (kind === 'cv') {
					expect(fallbackReason).toBe('ungrounded');
					expect(trace).toMatchObject({ via: 'deterministic', fallbackReason: 'ungrounded' });
					expect(sections).toContainEqual(
						expect.objectContaining({
							id: 'experience',
							content: expect.stringContaining(fixture.bullet),
							claims: []
						})
					);
				}
				traces.push({
					step: trace.step,
					providerId: trace.providerId,
					promptVersion: trace.promptVersion,
					promptHash: trace.promptHash,
					via,
					fallbackReason,
					warnings
				});
			}
			expect(replay.calls).toEqual(['brief_company', 'tailor_cv', 'tailor_letter']);
			await testInfo.attach('assisted-document-traces', {
				body: JSON.stringify(
					{
						model: replayModel,
						lang: fixture.lang,
						cvTemplateId: fixture.cvTemplateId,
						letterTemplateId: fixture.letterTemplateId,
						traces
					},
					null,
					2
				),
				contentType: 'application/json'
			});
			const { cv, letter } = draftPanels(page);
			const cvExport = await inspectDraft(
				cv,
				fixture,
				['Jane Doe', 'Example Works', fixture.bullet, 'TypeScript', '2020 – 2024'],
				[postingOnlySkill, unsupportedMetric, `${fixture.bullet}.`]
			);
			expect(docxParagraphWith(cvExport.xml, fixture.bullet)).toContain('<w:numPr>');
			await inspectDraft(
				letter,
				fixture,
				['Jane Doe', fixture.assistedLetter[0], fixture.assistedLetter[1], fixture.companyFact],
				[postingOnlySkill, unsupportedMetric, fixture.borrowedCompanyResult]
			);
		} finally {
			replay.close();
		}
	});

	test(`Provider replay accepts a valid scoped ${fixture.name} CV proposal`, async ({ page }) => {
		const replay = await startProviderReplay(fixture, undefined, undefined, true);
		try {
			await openDesk(page, fixture, replay.endpoint);
			const [response] = await Promise.all([
				page.waitForResponse('**/api/generate/cv'),
				page.getByRole('button', { name: 'Generate CV', exact: true }).click()
			]);
			expect(response.ok()).toBe(true);
			const { via, status, fallbackReason, sections, trace } = await response.json();
			expect(via).toBe('llm');
			expect(status.source).toBe('llm');
			expect(status.warnings).toEqual([]);
			expect(fallbackReason).toBeUndefined();
			expect(trace).toMatchObject({ promptVersion: '6', via: 'llm' });
			expect(sections).toContainEqual(
				expect.objectContaining({ id: 'skills', content: 'TypeScript' })
			);
			const { cv } = draftPanels(page);
			await inspectDraft(
				cv,
				fixture,
				['Jane Doe', 'Example Works', fixture.bullet, 'TypeScript'],
				[postingOnlySkill]
			);
			expect(replay.calls).toEqual(['brief_company', 'tailor_cv']);
		} finally {
			replay.close();
		}
	});

	test(`Out-of-order ${fixture.name} letter exports the coherent basic draft`, async ({ page }) => {
		const first =
			fixture.lang === 'en'
				? `I used TypeScript at Example Works as a ${fixture.title}.`
				: `Na Example Works, usei TypeScript como ${fixture.title}.`;
		const replay = await startProviderReplay(fixture, undefined, [
			first,
			fixture.assistedLetter[2],
			fixture.assistedLetter[0],
			fixture.companyFact
		]);
		try {
			await openDesk(page, fixture, replay.endpoint);
			const [response] = await Promise.all([
				page.waitForResponse('**/api/generate/letter'),
				page.getByRole('button', { name: 'Generate letter', exact: true }).click()
			]);
			expect(response.ok()).toBe(true);
			expect(await response.json()).toMatchObject({
				via: 'deterministic',
				fallbackReason: 'incomplete',
				lang: fixture.lang
			});
			expect(replay.calls).toEqual(['brief_company', 'tailor_letter']);
			const opening =
				fixture.lang === 'en'
					? `I am writing to apply for the ${fixture.title} role at Acme Cloud.`
					: `Candidato-me à vaga de ${fixture.title} em Acme Cloud.`;
			// Fit can match the skill label, but the billing bullet never ties it to this employer.
			const { letter } = draftPanels(page);
			const files = await inspectDraft(
				letter,
				fixture,
				[opening, fixture.companyFact, fixture.signoff],
				[first, fixture.assistedLetter[0], unsupportedMetric, fixture.bullet, 'Example Works']
			);
			for (const text of [files.xml, files.pdfText]) {
				const companyFactAt = text.indexOf(fixture.companyFact);
				expect(text.indexOf(opening)).toBeLessThan(companyFactAt);
				expect(companyFactAt).toBeLessThan(text.indexOf(fixture.signoff));
			}
		} finally {
			replay.close();
		}
	});

	test(`Provider replay keeps the exact ${fixture.name} role without a posting badge`, async ({
		page
	}) => {
		const replay = await startProviderReplay(fixture);
		try {
			await openDesk(page, fixture, replay.endpoint);
			const badge = fixture.lang === 'en' ? ' — Remote' : ' (Híbrido)';
			await page.getByRole('button', { name: /^(Company context|Contexto da empresa)$/ }).click();
			await page.locator('input[name="jobTitle"]').fill(fixture.title + badge);
			await reviewFit(page);
			const [response] = await Promise.all([
				page.waitForResponse('**/api/generate/letter'),
				page.getByRole('button', { name: 'Generate letter', exact: true }).click()
			]);
			expect(response.ok()).toBe(true);
			expect(await response.json()).toMatchObject({ via: 'llm', lang: fixture.lang });
			expect(replay.calls).toEqual(['brief_company', 'tailor_letter']);
			await expect(page.locator('input[name="jobTitle"]')).toHaveValue(fixture.title + badge);
			const { letter } = draftPanels(page);
			await inspectDraft(letter, fixture, ['Jane Doe', fixture.assistedLetter[0]], [badge.trim()]);
		} finally {
			replay.close();
		}
	});

	test(`Provider replay retains the original ${fixture.name} CV proof when the provider returns a rewrite`, async ({
		page
	}) => {
		const replay = await startProviderReplay(fixture, fixture.cvRewrite);
		try {
			await openDesk(page, fixture, replay.endpoint);
			const [response] = await Promise.all([
				page.waitForResponse('**/api/generate/cv'),
				page.getByRole('button', { name: 'Generate CV', exact: true }).click()
			]);
			expect(response.ok()).toBe(true);
			const { sections } = await response.json();
			const experience = sections.find((section: { id: string }) => section.id === 'experience');
			expect(experience.content).toContain(fixture.bullet);
			expect(experience.content).not.toContain(fixture.cvRewrite);
			expect(experience.claims).toEqual([]);
			expect(replay.calls).toEqual(['brief_company', 'tailor_cv']);
			const { cv } = draftPanels(page);
			await inspectDraft(
				cv,
				fixture,
				['Example Works', '2020 – 2024', fixture.bullet, 'TypeScript'],
				[fixture.cvRewrite, postingOnlySkill]
			);
		} finally {
			replay.close();
		}
	});
}

test('a required Go gap cannot become a claim in either Manual export', async ({ page }) => {
	const fixture = cases[0];
	const posting = [
		'Acme Cloud is hiring a Platform Engineer to build billing services.',
		'Requirements',
		'- Go',
		'- TypeScript'
	].join('\n');
	const required = page.locator('section[aria-labelledby="fit-map-mustHave"]');
	const go = required.locator('[data-requirement-term="Go"]');
	await openDesk(page, fixture, undefined, posting, ['cv', 'letter'], 'en', async () => {
		const fit = page.getByRole('button', { name: 'Fit', exact: true });
		if ((await fit.getAttribute('aria-pressed')) !== 'true') await fit.click();
		await expect(go).toHaveAttribute('data-requirement-status', 'gap');
		await expect(go.locator('[data-fit-quote]')).toHaveCount(0);
		await expect(required.locator('[data-requirement-term="TypeScript"]')).toHaveAttribute(
			'data-requirement-status',
			'covered'
		);
		const choice = go.getByRole('combobox', { name: 'Review decision: Go' });
		await expect(choice.locator('option[value="supported"]')).toHaveCount(0);
		await choice.selectOption('gap');
		await go.getByRole('button', { name: 'Confirm decision', exact: true }).click();
		await expect(go.locator('[data-fit-decision]')).toHaveAttribute('data-fit-decision', 'gap');
	});
	await expect(go).toHaveAttribute('data-requirement-status', 'gap');

	await page.getByRole('button', { name: 'Generate CV', exact: true }).click();
	await page.getByRole('button', { name: 'Generate letter', exact: true }).click();
	const { cv, letter } = draftPanels(page);
	const cvFiles = await inspectDraft(cv, fixture, ['Jane Doe', fixture.bullet, 'TypeScript']);
	const letterFiles = await inspectDraft(letter, fixture, [
		'Jane Doe',
		'Platform Engineer',
		fixture.bullet,
		fixture.signoff
	]);
	// The role title and evidence contain no Go, so its name belongs in Fit only.
	for (const { pdfText, xml } of [cvFiles, letterFiles]) {
		const visibleDocx = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
			.map((match) => match[1])
			.join(' ');
		for (const text of [pdfText, visibleDocx]) expect(text).not.toMatch(/\bGo(?:lang)?\b/);
	}
});
