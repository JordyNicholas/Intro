import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';
import JSZip from 'jszip';
import { Document, Packer, Paragraph } from 'docx';
import { getDocumentProxy } from 'unpdf';
import type { Application } from '../src/lib/domain/application';
import { deriveApplicationJobSpec } from '../src/lib/job/application-job-spec';
import type { Profile } from '../src/lib/domain/profile';
import { withReviewedFit } from '../src/lib/testing/fit-review';
import { CUSTOM_TEMPLATE_STORAGE_KEY, type CvTemplate } from '../src/lib/domain/template';
import {
	AXE_SAMPLE_APP_ID,
	AXE_STORAGE_KEYS,
	axeManualStudioState
} from '../src/lib/testing/axe-routes';

test.use({ baseURL: 'http://127.0.0.1:4318' });

const name = 'Zoë Rivera';
const school = 'Example Technical College';
const educationDates = '2018 – 2021';
const employer = 'Example Data Cooperative';
const roleDates = '2022 – 2025';
const proof = 'Built a TypeScript billing tool';
const edit = 'Reviewed for this application.';
const contactEmail = 'jane@example.com';

const pairs = [
	{
		label: 'Oxford Traditional',
		id: 'oxford-traditional',
		paper: 'a4',
		pdfSize: [595.28, 841.89],
		docxSize: [11906, 16838],
		cvMargin: 1080,
		letterSideMargin: 1440,
		cvDateEdge: 541.28,
		cvDateTab: 9746,
		afterExperience: ['Positions of Responsibility', 'Skills and Interests'],
		salutation: 'Dear Sir or Madam,',
		signoff: 'Yours faithfully,'
	},
	{
		label: 'Stanford Career',
		id: 'stanford-career',
		paper: 'letter',
		pdfSize: [612, 792],
		docxSize: [12240, 15840],
		cvMargin: 1440,
		letterSideMargin: 1800,
		cvDateEdge: 540,
		cvDateTab: 9360,
		afterExperience: ['Skills'],
		salutation: 'Dear Hiring Team,',
		signoff: 'Sincerely,'
	},
	{
		label: 'Europass-inspired',
		id: 'europass',
		letterId: 'europass-motivation',
		paper: 'a4',
		pdfSize: [595.28, 841.89],
		docxSize: [11906, 16838],
		cvMargin: 1080,
		letterSideMargin: 1440,
		cvDateEdge: 541.28,
		cvDateTab: 9746,
		afterExperience: [],
		salutation: 'Dear Hiring Team,',
		signoff: 'Sincerely,'
	}
] as const;

type Pair = (typeof pairs)[number];

function withReviewedTypeScriptProof(app: Application, profile: Profile) {
	const job = { ...app.job, rawText: 'Platform Engineer\nRequired: TypeScript', keywords: [] };
	return withReviewedFit(
		{
			...app,
			job,
			jobSpec: {
				...deriveApplicationJobSpec(job),
				mustHave: ['TypeScript'],
				keywords: [],
				edited: true
			}
		},
		profile
	);
}

async function bytesFrom(button: Locator) {
	const [download] = await Promise.all([button.page().waitForEvent('download'), button.click()]);
	return new Uint8Array(await readFile(await download.path()));
}

async function inspect(
	panel: Locator,
	pair: Pick<Pair, 'pdfSize' | 'docxSize' | 'cvMargin' | 'letterSideMargin'>,
	kind: 'cv' | 'letter'
) {
	const pdfBytes = await bytesFrom(panel.getByRole('button', { name: 'PDF', exact: true }));
	const pdf = await getDocumentProxy(pdfBytes);
	expect(pdf.numPages).toBe(1);
	const first = await pdf.getPage(1);
	const { width, height } = first.getViewport({ scale: 1 });
	expect(width).toBeCloseTo(pair.pdfSize[0], 1);
	expect(height).toBeCloseTo(pair.pdfSize[1], 1);
	const items = (await first.getTextContent()).items.filter((item) => 'str' in item);
	const text = items
		.map(({ str }) => str)
		.join(' ')
		.replace(/\s+/g, ' ');

	const docxBytes = await bytesFrom(panel.getByRole('button', { name: 'DOCX', exact: true }));
	const archive = await JSZip.loadAsync(docxBytes);
	const xml = await archive.file('word/document.xml')!.async('string');
	const relationships = await archive.file('word/_rels/document.xml.rels')!.async('string');
	const size = xml.match(/<w:pgSz\b[^>]*>/)?.[0];
	expect(size).toContain(`w:w="${pair.docxSize[0]}"`);
	expect(size).toContain(`w:h="${pair.docxSize[1]}"`);
	const margin = xml.match(/<w:pgMar\b[^>]*>/)?.[0];
	for (const edge of ['top', 'right', 'bottom', 'left']) {
		const expected =
			kind === 'cv'
				? pair.cvMargin
				: edge === 'left' || edge === 'right'
					? pair.letterSideMargin
					: 1440;
		expect(margin).toContain(`w:${edge}="${expected}"`);
	}
	return { items, text, xml, relationships };
}

function expectOrder(text: string, ...phrases: string[]) {
	let offset = -1;
	for (const phrase of phrases) {
		const next = text.indexOf(phrase, offset + 1);
		expect(next, `expected ${phrase} after offset ${offset}`).toBeGreaterThan(offset);
		offset = next;
	}
}

for (const pair of pairs) {
	test(`${pair.label} retains its page layout, date alignment, and sign-off after editing and reopening`, async ({
		page
	}) => {
		const state = axeManualStudioState('light');
		const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
		profile.identity.fullName = name;
		if (pair.id === 'europass') profile.languages = ['Spanish'];
		profile.education = [
			{ id: 'degree', school, degree: 'BSc Computing', start: '2018', end: '2021', details: [] }
		];
		profile.experience = [
			{
				id: 'role',
				title: 'Platform Engineer',
				company: employer,
				start: '2022',
				end: '2025',
				bullets: [proof]
			}
		];
		profile.leadership = [
			{
				id: 'volunteer',
				title: 'Volunteer Coordinator',
				company: 'Example Community Lab',
				bullets: ['Coordinated volunteer onboarding']
			}
		];
		state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
		const applications = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
		applications[0].templateId = pair.id;
		applications[0].letterTemplateId = 'letterId' in pair ? pair.letterId : pair.id;
		state[AXE_STORAGE_KEYS.applications] = JSON.stringify(
			applications.map((app: Application) => withReviewedTypeScriptProof(app, profile))
		);
		await page.addInitScript((entries) => {
			for (const [key, value] of Object.entries(entries)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		}, state);

		await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /^Generate CV$/i }).click();
		const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
		// The layout comparison is sequential. Wait until the first draft is
		// accepted before starting the second generation against a new snapshot.
		await expect(cv.locator('.letter-editor-surface')).toBeVisible();
		await page.getByRole('button', { name: /^Generate letter$/i }).click();
		const letter = page
			.getByRole('heading', { name: 'Letter draft', exact: true })
			.locator('../..');
		for (const draft of [cv, letter]) {
			const surface = draft.locator('.letter-editor-surface');
			await expect(surface).toHaveAttribute('data-paper', pair.paper);
			// Append to the known content paragraph. End moves to the end of a
			// visual line, which may be inside a wrapped contact email.
			const paragraph = draft.locator('.tiptap p').filter({ hasText: proof }).first();
			await expect(paragraph).toBeVisible();
			await paragraph.click();
			await paragraph.evaluate((node) => {
				const selection = window.getSelection()!;
				const end = document.createRange();
				end.selectNodeContents(node);
				end.collapse(false);
				selection.removeAllRanges();
				selection.addRange(end);
			});
			await page.keyboard.insertText(` ${edit}`);
			await expect(paragraph).toContainText(edit);
		}
		await expect(letter.locator('.tiptap')).toContainText(contactEmail);
		await expect
			.poll(() =>
				page.evaluate((key) => {
					const saved = JSON.parse(localStorage.getItem(key) ?? '[]') as {
						cvHtml?: string;
						letterHtml?: string;
					}[];
					return [saved[0]?.cvHtml, saved[0]?.letterHtml].map((html) =>
						html?.includes('Reviewed for this application.')
					);
				}, AXE_STORAGE_KEYS.applications)
			)
			.toEqual([true, true]);

		await page.reload({ waitUntil: 'networkidle' });
		const cvFiles = await inspect(cv, pair, 'cv');
		const letterFiles = await inspect(letter, pair, 'letter');
		expect(letterFiles.text).toContain(contactEmail);
		expect(letterFiles.xml).toContain(contactEmail);
		expect(letterFiles.relationships).toContain(`Target="mailto:${contactEmail}"`);
		for (const files of [cvFiles, letterFiles]) {
			expect(files.items[0]?.str).toBe(name);
			expect(files.xml).toContain(`>${name}</w:t>`);
			expect(files.xml).not.toContain(`**${name}**`);
		}
		for (const text of [cvFiles.text, cvFiles.xml]) {
			if (pair.id === 'europass') {
				expectOrder(
					text,
					name,
					'Work Experience',
					employer,
					roleDates,
					'Platform Engineer',
					proof,
					'Education and Training',
					school,
					educationDates,
					'Language Skills',
					'Spanish',
					'Personal Skills'
				);
				expect(text).not.toMatch(/\b(?:A[12]|B[12]|C[12])\b/);
			} else {
				expectOrder(
					text,
					name,
					'Education',
					school,
					educationDates,
					'Experience',
					employer,
					roleDates,
					proof,
					...pair.afterExperience
				);
			}
			expect(text).toContain(edit);
		}
		for (const text of [letterFiles.text, letterFiles.xml]) {
			expectOrder(
				text,
				name,
				pair.salutation,
				'Platform Engineer',
				proof,
				'I would welcome the opportunity to discuss',
				pair.signoff,
				name
			);
			expect(text).toContain(edit);
		}
		for (const date of [educationDates, roleDates]) {
			const pdfDate = cvFiles.items.find(({ str }) => str.trim() === date);
			expect(pdfDate, `PDF date ${date}`).toBeDefined();
			expect(pdfDate!.transform[4] + pdfDate!.width).toBeCloseTo(pair.cvDateEdge, 0);
			const line = cvFiles.xml
				.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
				?.find((value) => value.includes(date));
			const tab = line?.match(/<w:tab\b[^>]*w:val="right"[^>]*\/>/)?.[0];
			expect(tab).toContain(`w:pos="${pair.cvDateTab}"`);
		}
		const closing = letterFiles.xml
			.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
			?.find((line) => line.includes(pair.signoff));
		expect(closing).toContain('<w:keepLines/>');
		expect(closing).toMatch(/<w:br\/>[\s\S]*?Zoë Rivera/);

		if (pair.id === 'stanford-career') {
			const salutation = letterFiles.items.find(({ str }) => str === pair.salutation);
			const signoff = letterFiles.items.find(({ str }) => str === pair.signoff);
			// Same left margin for both blocks in the printed letter.
			expect(salutation?.transform[4]).toBeCloseTo(90, 0);
			expect(signoff?.transform[4]).toBeCloseTo(90, 0);
		}
	});
}

test('Yale OCS CV stays experience-first with editable bullets after reopening', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	profile.identity.fullName = name;
	profile.experience = [
		{
			id: 'role',
			title: 'Platform Engineer',
			company: employer,
			start: '2022',
			end: '2025',
			bullets: [proof]
		}
	];
	profile.education = [
		{ id: 'degree', school, degree: 'BSc Computing', start: '2018', end: '2021', details: [] }
	];
	profile.leadership = [
		{
			id: 'volunteer',
			title: 'Volunteer Coordinator',
			company: 'Example Community Lab',
			bullets: ['Coordinated volunteer onboarding']
		}
	];
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
	app.outputs = ['cv'];
	app.templateId = 'yale-ocs';
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([withReviewedFit(app, profile)]);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Generate CV', exact: true }).click();
	const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
	const editor = cv.locator('.tiptap');
	await expect(cv.locator('.letter-editor-surface')).toHaveAttribute('data-paper', 'letter');
	await expect(page.getByRole('button', { name: 'Generate letter', exact: true })).toHaveCount(0);
	const bullet = editor.locator('li p').filter({ hasText: proof });
	await bullet.click();
	await bullet.press('End');
	await page.keyboard.insertText(`. ${edit}`);
	await expect(bullet).toContainText(edit);
	await expect
		.poll(() =>
			page.evaluate(
				({ key, edit }) => {
					const [saved] = JSON.parse(localStorage.getItem(key) ?? '[]');
					return saved?.cvHtml?.includes(edit);
				},
				{ key: AXE_STORAGE_KEYS.applications, edit }
			)
		)
		.toBe(true);

	await page.reload({ waitUntil: 'networkidle' });
	await expect(bullet).toContainText(edit);
	const cvFiles = await inspect(
		cv,
		{
			pdfSize: [612, 792],
			docxSize: [12240, 15840],
			cvMargin: 1080,
			letterSideMargin: 1440
		},
		'cv'
	);
	for (const raw of [cvFiles.text, cvFiles.xml]) {
		const text = raw.replaceAll('&amp;', '&');
		expectOrder(
			text,
			name,
			'Experience',
			employer,
			roleDates,
			proof,
			edit,
			'Education',
			school,
			educationDates,
			'Skills',
			'Leadership & Activities',
			'Coordinated volunteer onboarding'
		);
	}
	const wordBullet = cvFiles.xml
		.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
		?.find((p) => p.includes(proof));
	expect(wordBullet).toContain('<w:numPr>');
	expect(wordBullet).toContain(edit);
});

test('Stanford Email keeps its concise layout through an older template ID, edit, and reopen', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	profile.identity.fullName = name;
	profile.experience = [
		{ id: 'role', title: 'Platform Engineer', company: employer, bullets: [proof] }
	];
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
	app.outputs = ['letter'];
	app.letterTemplateId = 'concise';
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([
		withReviewedTypeScriptProof(app, profile)
	]);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Generate letter', exact: true }).click();
	const letter = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
	const opening = letter.locator('.tiptap p').filter({ hasText: 'I am writing to apply for' });
	await expect(letter.locator('.letter-editor-surface')).toHaveAttribute('data-paper', 'letter');
	await expect(page.getByRole('button', { name: 'Generate CV', exact: true })).toHaveCount(0);
	await opening.click();
	await opening.press('End');
	await page.keyboard.insertText(` ${edit}`);
	await expect
		.poll(() =>
			page.evaluate(
				({ key, edit }) => {
					const [saved] = JSON.parse(localStorage.getItem(key) ?? '[]');
					return [saved?.letterDraftLayout, saved?.letterHtml?.includes(edit)];
				},
				{ key: AXE_STORAGE_KEYS.applications, edit }
			)
		)
		.toEqual([{ templateId: 'stanford-email', length: 'concise' }, true]);

	await page.reload({ waitUntil: 'networkidle' });
	await expect(opening).toContainText(edit);
	const files = await inspect(
		letter,
		{
			pdfSize: [612, 792],
			docxSize: [12240, 15840],
			cvMargin: 1440,
			letterSideMargin: 1800
		},
		'letter'
	);
	for (const raw of [files.text, files.xml]) {
		expectOrder(
			raw,
			name,
			'Dear Hiring Team,',
			'I am writing to apply for',
			edit,
			employer,
			'Kind regards,',
			name
		);
	}
	const pdfName = files.items.find(({ str }) => str === name);
	const pdfSignoff = files.items.find(({ str }) => str === 'Kind regards,');
	expect(pdfName?.height).toBeCloseTo(15, 0);
	expect(pdfSignoff?.transform[4]).toBeCloseTo(90, 0);
	const paragraphs = files.xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
	const wordOpening = paragraphs.find((row) => row.includes('I am writing to apply'));
	expect(wordOpening).toContain('w:line="308"');
	expect(wordOpening).toContain('w:after="100"');
	const wordSignoff = paragraphs.find((row) => row.includes('Kind regards,'));
	expect(wordSignoff).toContain('<w:keepLines/>');
	expect(wordSignoff).toMatch(/<w:br\/>[\s\S]*?Zoë Rivera/);
});

test('an uploaded DOCX contributes section order but no sample text to exports', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	profile.identity.fullName = name;
	profile.experience = [
		{ id: 'role', title: 'Platform Engineer', company: employer, bullets: [proof] }
	];
	profile.education = [{ id: 'degree', school, degree: 'BSc Computing', details: [] }];
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
	app.outputs = ['cv'];
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([withReviewedFit(app, profile)]);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);
	const modelName = 'My skills-first CV';
	const sample = 'Uploaded sample only: Sample Harbor delivered 91 crates.';
	const buffer = await Packer.toBuffer(
		new Document({
			sections: [
				{
					children: ['SKILLS', sample, 'EXPERIENCE', sample, 'EDUCATION', sample].map(
						(text) => new Paragraph(text)
					)
				}
			]
		})
	);

	await page.goto('/app/templates', { waitUntil: 'networkidle' });
	await page.getByText('Build your own', { exact: true }).click();
	const [response] = await Promise.all([
		page.waitForResponse('**/api/templates/infer-from-file'),
		page.getByLabel('Upload PDF or DOCX').setInputFiles({
			name: 'original-synthetic-model.docx',
			mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
			buffer
		})
	]);
	expect(response.ok()).toBe(true);
	expect(await response.json()).toMatchObject({
		ok: true,
		inferred: { sections: ['skills', 'experience', 'education'] }
	});
	await page.getByLabel('Model name').fill(modelName);
	const sections = page.getByRole('group', { name: 'Uploaded CV sections' });
	await sections.getByRole('button', { name: 'Education', exact: true }).click();
	await page.getByRole('button', { name: 'Save uploaded model' }).click();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(page.getByLabel('Model name')).toHaveValue(modelName);
	await expect(sections.getByRole('button', { name: 'Education', exact: true })).toHaveAttribute(
		'aria-pressed',
		'false'
	);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const option = page.getByRole('option', { name: modelName, exact: true });
	await option.click();
	await expect(option).toHaveAttribute('aria-selected', 'true');
	await page.getByRole('button', { name: 'Generate CV', exact: true }).click();
	const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
	await expect(cv.locator('.tiptap')).toContainText(proof);
	const files = await inspect(
		cv,
		{ pdfSize: [612, 792], docxSize: [12240, 15840], cvMargin: 1080, letterSideMargin: 1440 },
		'cv'
	);
	for (const output of [files.text, files.xml]) {
		expectOrder(output, name, 'Skills', 'TypeScript', 'Experience', employer, proof);
		expect(output).not.toMatch(/Sample Harbor|91 crates|Example Technical College/);
	}
	expect(
		files.xml.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)?.find((line) => line.includes(proof))
	).toContain('<w:numPr>');
});

test('a customized Blank CV keeps the chosen section order and editable bullets after reopening', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	profile.identity.fullName = name;
	profile.experience = [
		{ id: 'role', title: 'Platform Engineer', company: employer, bullets: [proof] }
	];
	profile.education = [
		{ id: 'degree', school, degree: 'BSc Computing', start: '2018', end: '2021', details: [] }
	];
	const custom = {
		id: 'blank',
		name: 'Blank',
		kind: 'blank',
		description: 'Fixture with the person’s selected section order.',
		sections: ['skills', 'experience'],
		density: 'balanced',
		headingStyle: 'plain',
		layout: 'us-classic',
		defaultLang: 'en'
	} satisfies CvTemplate;
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
	app.outputs = ['cv'];
	app.templateId = 'blank';
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([withReviewedFit(app, profile)]);
	state[CUSTOM_TEMPLATE_STORAGE_KEY] = JSON.stringify(custom);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Generate CV', exact: true }).click();
	const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
	const bullet = cv.locator('.tiptap li p').filter({ hasText: proof });
	await expect(cv.locator('.letter-editor-surface')).toHaveAttribute('data-paper', 'letter');
	await bullet.click();
	await bullet.press('End');
	await page.keyboard.insertText(`. ${edit}`);
	await expect
		.poll(() =>
			page.evaluate(
				({ key, edit }) => {
					const [saved] = JSON.parse(localStorage.getItem(key) ?? '[]');
					return saved?.cvHtml?.includes(edit);
				},
				{ key: AXE_STORAGE_KEYS.applications, edit }
			)
		)
		.toBe(true);

	await page.reload({ waitUntil: 'networkidle' });
	await expect(bullet).toContainText(edit);
	const files = await inspect(
		cv,
		{
			pdfSize: [612, 792],
			docxSize: [12240, 15840],
			cvMargin: 1080,
			letterSideMargin: 1440
		},
		'cv'
	);
	for (const raw of [files.text, files.xml]) {
		expectOrder(raw, name, 'Skills', 'TypeScript', 'Experience', employer, proof, edit);
		expect(raw).not.toContain(school);
	}
	const wordBullet = files.xml
		.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
		?.find((paragraph) => paragraph.includes(proof));
	expect(wordBullet).toContain('<w:numPr>');
	expect(wordBullet).toContain(edit);
});
for (const lang of ['en', 'pt'] as const) {
	test(`Stanford Email exports one relevant, attributed accomplishment (${lang})`, async ({
		page
	}) => {
		const state = axeManualStudioState('light');
		const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
		const title = lang === 'en' ? 'Platform Engineer' : 'Engenheira de Plataforma';
		const technology = 'PostgreSQL';
		const source =
			lang === 'en'
				? 'Reduced PostgreSQL recovery time by 24%.'
				: 'Reduziu o tempo de recuperação do PostgreSQL em 24%.';
		const accomplishment =
			lang === 'en'
				? 'At First Harbor, I reduced PostgreSQL recovery time by 24%.'
				: 'Em First Harbor, reduzi o tempo de recuperação do PostgreSQL em 24%.';
		profile.experience = [
			{
				id: 'recent',
				title,
				company: 'Second Harbor',
				bullets: [lang === 'en' ? 'Organized the annual survey.' : 'Organizou a pesquisa anual.']
			},
			{ id: 'older', title, company: 'First Harbor', bullets: [source] }
		];
		state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
		const applications = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
		applications[0].lang = lang;
		applications[0].letterTemplateId = 'stanford-email';
		applications[0].job = {
			source: 'paste',
			companyName: 'Northwind',
			jobTitle: title,
			rawText: `${lang === 'en' ? 'Requirements:' : 'Requisitos:'}\n- ${technology}\n- Redis`,
			keywords: [technology, 'Redis']
		};
		state[AXE_STORAGE_KEYS.applications] = JSON.stringify(
			applications.map((app: Application) => withReviewedFit(app, profile))
		);
		await page.addInitScript((entries) => {
			for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
		}, state);
		await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: 'Generate letter', exact: true }).click();
		const panel = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
		await expect(panel.locator('.tiptap')).toContainText(accomplishment);
		const files = await inspect(
			panel,
			{ pdfSize: [612, 792], docxSize: [12240, 15840], cvMargin: 1440, letterSideMargin: 1800 },
			'letter'
		);
		for (const output of [files.text, files.xml]) {
			expectOrder(
				output,
				title,
				accomplishment,
				lang === 'en' ? 'Kind regards,' : 'Atenciosamente,'
			);
			expect(output).not.toMatch(/Second Harbor|Redis/);
			expect(output.match(/24%/g)).toHaveLength(1);
		}
	});
}

test('the CV warns with its exact page count before export and clears after a shorter edit', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]!);
	app.outputs = ['cv'];
	app.templateId = 'br-estrategico';
	app.cvDraftLayout = {
		templateId: 'br-estrategico',
		density: 'balanced',
		headingStyle: 'plain',
		layout: 'br-strategic'
	};
	// The fitted draft is exactly two pages. One final paragraph tips it onto a third.
	app.cvHtml =
		'<h1>Alex Exemplo</h1><h2>Experiência</h2>' +
		'<p>Coordenou a manutenção e a revisão do planejamento de desenvolvimento de</p>'.repeat(75) +
		'<p>Revisado.</p>';
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([withReviewedFit(app, profile)]);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const cv = page.locator('#cv-draft-pane');
	const warning = cv.getByText('This CV uses 3 pages.', { exact: false });
	await expect(warning).toBeVisible();
	const blockedPdf = cv.getByRole('button', { name: 'PDF', exact: true });
	await blockedPdf.click();
	await expect(cv.getByRole('alert')).toContainText('This CV uses 3 pages.');

	const lastParagraph = cv.locator('.tiptap p').last();
	await expect(lastParagraph).toHaveText('Revisado.');
	await lastParagraph.evaluate((node) => {
		const editor = node.closest<HTMLElement>('[contenteditable="true"]')!;
		editor.focus();
		const selection = window.getSelection()!;
		const range = document.createRange();
		range.selectNodeContents(node);
		selection.removeAllRanges();
		selection.addRange(range);
	});
	const readSelection = () => page.evaluate(() => window.getSelection()?.toString());
	await expect.poll(readSelection).toBe('Revisado.');
	await page.keyboard.press('Backspace');
	await expect(cv.locator('.tiptap')).not.toContainText('Revisado.');
	await expect(warning).toHaveCount(0);

	const saved = await bytesFrom(blockedPdf);
	const pdf = await getDocumentProxy(saved);
	expect(pdf.numPages).toBe(2);
});
