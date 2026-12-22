import { expect, test, type Page } from '@playwright/test';
import { APPLICATIONS_STORAGE_KEY, type Application } from '../src/lib/domain/application';
import { AXE_SAMPLE_APP_ID, axeManualStudioState } from '../src/lib/testing/axe-routes';
import { tailorReviseCopy } from '../src/lib/ui/tailor-revise-view';

const copy = tailorReviseCopy('en');
type Kind = 'cv' | 'letter';
const other = (kind: Kind): Kind => (kind === 'cv' ? 'letter' : 'cv');
const generateName = (kind: Kind) => (kind === 'cv' ? copy.generateCv : copy.generateLetter);
const waitText = (kind: Kind) => (kind === 'cv' ? copy.waitForCv : copy.waitForLetter);
const draftKey = (kind: Kind) => (kind === 'cv' ? 'cvHtml' : 'letterHtml');

async function openDesk(page: Page) {
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, axeManualStudioState('light'));
	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
}

async function savedDraft(page: Page, kind: Kind) {
	return page.evaluate(
		({ key, field }) => (JSON.parse(localStorage.getItem(key)!) as Application[])[0]?.[field],
		{ key: APPLICATIONS_STORAGE_KEY, field: draftKey(kind) }
	);
}

function generateButton(page: Page, kind: Kind) {
	return page.getByRole('button', { name: generateName(kind), exact: true });
}

for (const first of ['cv', 'letter'] as const) {
	test(`serializes ${first} then ${other(first)} and reopens both accepted drafts`, async ({
		page
	}) => {
		const calls: string[] = [];
		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		const second = other(first);
		await page.route('**/api/generate/*', async (route) => {
			const kind = new URL(route.request().url()).pathname.split('/').at(-1)!;
			calls.push(kind);
			const response = await route.fetch();
			if (kind === first) await held;
			await route.fulfill({ response });
		});
		await openDesk(page);
		try {
			await generateButton(page, first).click();
			await expect.poll(() => calls).toEqual([first]);
			await expect(generateButton(page, second)).toBeDisabled();
			await expect(page.getByText(waitText(first), { exact: true })).toBeVisible();
			// A dispatched click must not launch another request while the active one is held.
			await generateButton(page, second).dispatchEvent('click');
			expect(calls).toEqual([first]);
			expect(await savedDraft(page, second)).toBeFalsy();
		} finally {
			release();
		}
		await expect(generateButton(page, second)).toBeEnabled();
		await expect.poll(() => savedDraft(page, first)).toBeTruthy();
		const firstHtml = await savedDraft(page, first);
		await generateButton(page, second).click();
		await expect.poll(() => savedDraft(page, second)).toBeTruthy();
		const secondHtml = await savedDraft(page, second);
		expect(calls).toEqual([first, second]);
		expect(await savedDraft(page, first)).toEqual(firstHtml);
		await expect(page.locator('[data-draft-generation-wait]')).toHaveCount(0);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('#cv-draft-pane .tiptap')).toBeVisible();
		await expect(page.locator('#letter-draft-pane .tiptap')).toBeVisible();
		expect(await savedDraft(page, first)).toEqual(firstHtml);
		expect(await savedDraft(page, second)).toEqual(secondHtml);
	});
}

test('cancelling CV generation releases the letter without accepting the late CV result', async ({
	page
}) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	let responseReady = false;
	await page.route('**/api/generate/cv', async (route) => {
		const response = await route.fetch();
		responseReady = true;
		await held;
		// The client cancelled this request before the held response was delivered.
		await route.fulfill({ response }).catch(() => {});
	});
	await openDesk(page);
	try {
		await generateButton(page, 'cv').click();
		await expect.poll(() => responseReady).toBe(true);
		await expect(generateButton(page, 'letter')).toBeDisabled();
		await page.locator('[data-generation="cancel"] button').click();
		await expect(generateButton(page, 'letter')).toBeEnabled();
		await expect(page.locator('[data-code="aborted"]')).toBeVisible();
		await generateButton(page, 'letter').click();
		await expect.poll(() => savedDraft(page, 'letter')).toBeTruthy();
	} finally {
		release();
	}
	await expect(generateButton(page, 'cv')).toBeEnabled();
	expect(await savedDraft(page, 'cv')).toBeFalsy();
	await page.unroute('**/api/generate/cv');
	await generateButton(page, 'cv').click();
	await expect.poll(() => savedDraft(page, 'cv')).toBeTruthy();
});

test('a letter error releases CV generation and permits retry', async ({ page }) => {
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	let attempts = 0;
	await page.route('**/api/generate/letter', async (route) => {
		attempts++;
		if (attempts === 1) {
			await held;
			await route.fulfill({ status: 503, json: { ok: false, message: 'Fixture failure' } });
		} else {
			await route.continue();
		}
	});
	await openDesk(page);
	try {
		await generateButton(page, 'letter').click();
		await expect.poll(() => attempts).toBe(1);
		await expect(generateButton(page, 'cv')).toBeDisabled();
	} finally {
		release();
	}
	await expect(page.locator('#action-error-letter')).toBeVisible();
	await expect(generateButton(page, 'cv')).toBeEnabled();
	expect(await savedDraft(page, 'letter')).toBeFalsy();
	await generateButton(page, 'cv').click();
	await expect.poll(() => savedDraft(page, 'cv')).toBeTruthy();
	await generateButton(page, 'letter').click();
	await expect.poll(() => savedDraft(page, 'letter')).toBeTruthy();
	expect(attempts).toBe(2);
});
