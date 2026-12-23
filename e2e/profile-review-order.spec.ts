import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { Document, Packer, Paragraph } from 'docx';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { AXE_STORAGE_KEYS, axeManualStudioState } from '../src/lib/testing/axe-routes';

const lines = [
	'Jane Doe',
	'jane@example.com',
	'Education',
	'Example College',
	'Skills',
	'TypeScript, SQL',
	'Summary',
	'Builds reliable products.',
	'Experience',
	'Software Engineer | Example Studio',
	'2020 - Present',
	'- Builds useful interfaces.'
];
const sourceOrder = [
	'Contact details',
	'Education',
	'Skills',
	'Summary',
	'Experience',
	'Languages',
	'Certifications',
	'Links'
];
const defaultOrder = [
	'Contact details',
	'Summary',
	'Experience',
	'Education',
	'Skills',
	'Languages',
	'Certifications',
	'Links'
];

test.beforeEach(async ({ page }) => {
	await page.addInitScript((data) => {
		for (const [key, value] of Object.entries(data)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, axeManualStudioState('light'));
});

function index(page: Page) {
	return page.getByRole('navigation', { name: 'Profile sections' });
}

async function assertLayout(page: Page, expected: string[]) {
	const links = index(page).getByRole('link');
	await expect(links).toHaveCount(expected.length);
	for (const [i, name] of expected.entries()) await expect(links.nth(i)).toHaveAccessibleName(name);
	const cards = page.locator('.review-editors > section');
	const boxes = await cards.evaluateAll((elements) =>
		elements.map((el) => {
			const { x, y, width } = el.getBoundingClientRect();
			return { x, y, width };
		})
	);
	expect(boxes).toHaveLength(expected.length);
	expect(new Set(boxes.map(({ x, width }) => `${x}:${width}`)).size).toBe(1);
	expect(boxes.map(({ y }) => y)).toEqual(boxes.map(({ y }) => y).sort((a, b) => a - b));
	const targets = await links.evaluateAll((elements) =>
		elements.map((el) => el.getAttribute('href'))
	);
	expect(await cards.evaluateAll((elements) => elements.map((el) => '#' + el.id))).toEqual(targets);
}

for (const kind of ['pdf', 'docx'] as const) {
	test(`real ${kind.toUpperCase()} import sets one ordered review column and survives reload`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1370, height: 850 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/app/profile');
		await expect(page.getByText('Default profile order')).toBeVisible();
		await page.getByRole('button', { name: 'Import', exact: true }).click();
		let buffer: Buffer;
		if (kind === 'pdf') {
			const doc = await PDFDocument.create();
			const font = await doc.embedFont(StandardFonts.Helvetica);
			const sheet = doc.addPage([612, 792]);
			lines.forEach((text, i) => sheet.drawText(text, { x: 54, y: 735 - i * 21, font, size: 12 }));
			buffer = Buffer.from(await doc.save());
		} else {
			buffer = await Packer.toBuffer(
				new Document({ sections: [{ children: lines.map((text) => new Paragraph(text)) }] })
			);
		}
		await page
			.locator('input[type=file]')
			.first()
			.setInputFiles({
				name: `Outline.${kind}`,
				mimeType:
					kind === 'pdf'
						? 'application/pdf'
						: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
				buffer
			});
		await expect(page.locator('[data-review-order=source]')).toContainText(`Outline.${kind}`);
		await assertLayout(page, sourceOrder);
		const skills = index(page).getByRole('link', { name: 'Skills', exact: true });
		await skills.press('Enter');
		await expect(page.getByRole('region', { name: 'Skills', exact: true })).toBeFocused();
		await expect(skills).toHaveAttribute('aria-current', 'location');
		await page.reload();
		await expect(page.locator('[data-review-order=source]')).toBeVisible();
		await assertLayout(page, sourceOrder);
	});
}

test('paste preserves CV heading order without treating LinkedIn paste as the CV', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/app/profile');
	await expect(page.getByText('Default profile order')).toBeVisible();
	await assertLayout(page, defaultOrder);
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	const editor = page.getByRole('textbox', { name: 'Full CV copy' });
	await expect(editor).toHaveAttribute('contenteditable', 'true');
	await editor.click();
	for (const [i, line] of lines.entries()) {
		if (i) await page.keyboard.press('Enter');
		await page.keyboard.insertText(line);
	}
	await page.getByRole('button', { name: 'Add CV paste' }).click();
	await expect(page.locator('[data-review-order=source]')).toContainText('Pasted CV');
	await assertLayout(page, sourceOrder);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	// Use the same endpoint and source marker as Profile > Import > LinkedIn.
	const response = await page.request.post('/api/profile/ingest-paste', {
		data: { source: 'linkedin', text: [...lines].reverse().join('\n') }
	});
	expect(response.ok()).toBe(true);
	expect((await response.json()).profile.rawSources[0].cvSectionOrder).toBeUndefined();
});

test('PDF layout import keeps two same-employer roles and credential fields in Profile Review', async ({
	page
}) => {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const sheet = doc.addPage([612, 792]);
	const rows = [
		'Jane Doe',
		'jane@example.com',
		'Experience',
		'Example Studio | March 2023 - December 2024',
		'Platform Engineer',
		'- Automated staging releases.',
		'Example Studio | January 2021 - February 2023',
		'Systems Analyst',
		'- Reviewed maintenance reports.',
		'Certifications',
		'Cloud Operations',
		'Issuer: Example Institute',
		'Issued: March 2024'
	];
	rows.forEach((text, i) => sheet.drawText(text, { x: 54, y: 735 - i * 21, font, size: 12 }));
	const buffer = Buffer.from(await doc.save());
	const documentRevision = createHash('sha256').update(buffer).digest('hex');
	await page.goto('/app/profile');
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await page.locator('input[type=file]').first().setInputFiles({
		name: 'Role-layout.pdf',
		mimeType: 'application/pdf',
		buffer
	});
	await expect(page.locator('[data-review-order=source]')).toContainText('Role-layout.pdf');
	const stored = await page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key)!),
		AXE_STORAGE_KEYS.profile
	);
	expect(stored.experience).toEqual(
		expect.arrayContaining([
			expect.objectContaining({
				title: 'Platform Engineer',
				company: 'Example Studio',
				start: 'March 2023',
				end: 'December 2024',
				bullets: ['Automated staging releases.'],
				documentOrigin: expect.objectContaining({
					documentRevision,
					title: 'p1:l5',
					bullets: ['p1:l6']
				})
			}),
			expect.objectContaining({
				title: 'Systems Analyst',
				company: 'Example Studio',
				start: 'January 2021',
				end: 'February 2023',
				bullets: ['Reviewed maintenance reports.'],
				documentOrigin: expect.objectContaining({
					documentRevision,
					title: 'p1:l8',
					bullets: ['p1:l9']
				})
			}),
			expect.objectContaining({
				id: 'e1',
				company: 'Acme Cloud',
				bullets: ['Shipped the billing API']
			})
		])
	);
	expect(stored.experience).toHaveLength(3);
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await page.locator('input[type=file]').first().setInputFiles({
		name: 'Role-layout.pdf',
		mimeType: 'application/pdf',
		buffer
	});
	await expect(page.locator('[data-review-order=source]')).toContainText('Role-layout.pdf');
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Accomplishment 1' })).toHaveCount(3);
	const restored = await page.evaluate(
		(key) => JSON.parse(localStorage.getItem(key)!),
		AXE_STORAGE_KEYS.profile
	);
	expect(restored.experience).toEqual(stored.experience);
	await expect(page.getByRole('textbox', { name: 'Certification name' })).toHaveValue(
		'Cloud Operations'
	);
	await expect(page.getByRole('textbox', { name: 'Issuing organization' })).toHaveValue(
		'Example Institute'
	);
});
