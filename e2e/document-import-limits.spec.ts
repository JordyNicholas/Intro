import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { DOCUMENT_BYTE_LIMIT, DOCUMENT_PAGE_LIMIT } from '../src/lib/profile/document-limits';
import { profileStorageKey } from '../src/lib/profile/slots';

for (const lang of ['en', 'pt'] as const) {
	test(`document limits preserve the active profile and provide recovery in ${lang}`, async ({
		page
	}) => {
		await page.addInitScript((locale) => {
			localStorage.setItem(
				'intro-ai-connection-v1',
				JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
			);
			localStorage.setItem('intro-studio-lang-v1', locale);
		}, lang);
		await page.goto('/app/profile', { waitUntil: 'networkidle' });
		const key = profileStorageKey(lang);
		const before = await page.evaluate((key) => localStorage.getItem(key), key);
		let requests = 0;
		page.on('request', (request) => {
			if (request.url().endsWith('/api/profile/ingest-file')) requests++;
		});
		const input = page.locator('input[type=file]').first();
		await input.setInputFiles({
			name: 'oversized.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.alloc(DOCUMENT_BYTE_LIMIT + 1)
		});
		await expect(page.locator('#import-action-error')).toContainText(
			lang === 'en'
				? 'The document is too large to import.'
				: 'O documento é grande demais para importar.'
		);
		expect(requests).toBe(0);
		const doc = await PDFDocument.create();
		for (let i = 0; i <= DOCUMENT_PAGE_LIMIT; i++) doc.addPage();
		const response = page.waitForResponse('**/api/profile/ingest-file');
		await input.setInputFiles({
			name: 'long.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from(await doc.save())
		});
		expect((await response).status()).toBe(422);
		await expect(page.locator('#import-action-error')).toContainText(
			lang === 'en' ? 'The PDF has more than 20 pages.' : 'O PDF tem mais de 20 páginas.'
		);
		expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
	});
}

test('template import maps a smaller transport upload limit to actionable recovery', async ({
	page
}) => {
	await page.addInitScript(() => {
		localStorage.setItem(
			'intro-ai-connection-v1',
			JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
		);
		localStorage.setItem('intro-studio-lang-v1', 'en');
	});
	await page.route('**/api/templates/infer-from-file', (route) =>
		route.fulfill({ status: 413, contentType: 'text/plain', body: 'Request too large' })
	);
	await page.goto('/app/templates', { waitUntil: 'networkidle' });
	await page.getByText('Build your own', { exact: true }).click();
	await page.getByLabel('Upload PDF or DOCX').setInputFiles({
		name: 'fixture.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('fixture')
	});
	await expect(page.getByRole('alert')).toContainText(
		'The file exceeds this installation’s upload limit. Use a smaller export.'
	);
});
