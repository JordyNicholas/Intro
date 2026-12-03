import { readFile } from 'node:fs/promises';
import { expect, test, type Locator } from '@playwright/test';
import JSZip from 'jszip';
import { getDocumentProxy } from 'unpdf';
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

async function bytesFrom(button: Locator) {
	const [download] = await Promise.all([button.page().waitForEvent('download'), button.click()]);
	return new Uint8Array(await readFile(await download.path()));
}

async function inspect(panel: Locator, marginTwips: 1080 | 1440) {
	const pdfBytes = await bytesFrom(panel.getByRole('button', { name: 'PDF', exact: true }));
	const pdf = await getDocumentProxy(pdfBytes);
	expect(pdf.numPages).toBe(1);
	const first = await pdf.getPage(1);
	const { width, height } = first.getViewport({ scale: 1 });
	expect(width).toBeCloseTo(595.28, 1);
	expect(height).toBeCloseTo(841.89, 1);
	const items = (await first.getTextContent()).items.filter((item) => 'str' in item);
	const text = items
		.map(({ str }) => str)
		.join(' ')
		.replace(/\s+/g, ' ');

	const docxBytes = await bytesFrom(panel.getByRole('button', { name: 'DOCX', exact: true }));
	const archive = await JSZip.loadAsync(docxBytes);
	const xml = await archive.file('word/document.xml')!.async('string');
	expect(xml).toMatch(/<w:pgSz\b[^>]*w:w="11906"[^>]*w:h="16838"/);
	const margin = xml.match(/<w:pgMar\b[^>]*>/)?.[0];
	for (const edge of ['top', 'right', 'bottom', 'left']) {
		expect(margin).toContain(`w:${edge}="${marginTwips}"`);
	}
	return { items, text, xml };
}

function expectOrder(text: string, ...phrases: string[]) {
	let offset = -1;
	for (const phrase of phrases) {
		const next = text.indexOf(phrase, offset + 1);
		expect(next, `expected ${phrase} after offset ${offset}`).toBeGreaterThan(offset);
		offset = next;
	}
}

test('Oxford pair retains its A4 layout, date alignment, and sign-off after editing and reopening', async ({
	page
}) => {
	const state = axeManualStudioState('light');
	const profile = JSON.parse(state[AXE_STORAGE_KEYS.profile]!);
	profile.identity.fullName = name;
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
	applications[0].templateId = 'oxford-traditional';
	applications[0].letterTemplateId = 'oxford-traditional';
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify(applications);
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /^Generate CV$/i }).click();
	await page.getByRole('button', { name: /^Generate letter$/i }).click();
	const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
	const letter = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
	for (const draft of [cv, letter]) {
		const surface = draft.locator('.letter-editor-surface');
		await expect(surface).toHaveAttribute('data-paper', 'a4');
		const paragraph = draft.locator('.tiptap p').first();
		await paragraph.click();
		await paragraph.press('End');
		await page.keyboard.insertText(` ${edit}`);
		await expect(draft.locator('.tiptap')).toContainText(edit);
	}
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
	const cvFiles = await inspect(cv, 1080);
	const letterFiles = await inspect(letter, 1440);
	for (const files of [cvFiles, letterFiles]) {
		expect(files.items[0]?.str).toBe(name);
		expect(files.xml).toContain(`>${name}</w:t>`);
		expect(files.xml).not.toContain(`**${name}**`);
	}
	for (const text of [cvFiles.text, cvFiles.xml]) {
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
			'Positions of Responsibility',
			'Skills and Interests'
		);
		expect(text).toContain(edit);
	}
	for (const text of [letterFiles.text, letterFiles.xml]) {
		expectOrder(
			text,
			name,
			'Dear Sir or Madam,',
			'Platform Engineer',
			proof,
			'Yours faithfully,',
			name
		);
		expect(text).toContain(edit);
	}
	for (const date of [educationDates, roleDates]) {
		const pdfDate = cvFiles.items.find(({ str }) => str.trim() === date);
		expect(pdfDate, `PDF date ${date}`).toBeDefined();
		expect(pdfDate!.transform[4] + pdfDate!.width).toBeCloseTo(541.28, 0);
		const line = cvFiles.xml
			.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
			?.find((value) => value.includes(date));
		expect(line).toMatch(/<w:tab\b(?=[^>]*w:val="right")(?=[^>]*w:pos="9746")[^>]*\/>/);
	}
	const closing = letterFiles.xml
		.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)
		?.find((line) => line.includes('Yours faithfully,'));
	expect(closing).toContain('<w:keepLines/>');
	expect(closing).toMatch(/<w:br\/>[\s\S]*?Zoë Rivera/);
});
