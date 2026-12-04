import { expect, test, type Locator } from '@playwright/test';
import {
	AXE_SAMPLE_APP_ID,
	AXE_STORAGE_KEYS,
	axeManualStudioDraftState
} from '../src/lib/testing/axe-routes';

test.use({ baseURL: 'http://127.0.0.1:4318' });

async function selectPassage(paragraph: Locator) {
	await paragraph.evaluate((element) => {
		const editor = element.closest<HTMLElement>('[contenteditable="true"]')!;
		editor.focus();
		const range = document.createRange();
		range.selectNodeContents(element);
		const selection = document.getSelection()!;
		selection.removeAllRanges();
		selection.addRange(range);
	});
}

test('scoped editor actions review a shorter proposal and discard a stale clarification', async ({
	page
}) => {
	const original = 'I built the billing API with TypeScript.';
	const shorter = 'I built the TypeScript billing API.';
	const adjacent = 'I kept its release notes current.';
	const late = 'I used TypeScript to build the billing API.';
	const state = axeManualStudioDraftState('light');
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]);
	app.letterHtml = `<p><strong>${original}</strong></p><p>${adjacent}</p>`;
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([app]);
	state[AXE_STORAGE_KEYS.connection] = JSON.stringify({
		kind: 'local',
		provider: 'ollama',
		status: 'ready',
		model: 'fixture-local',
		baseUrl: 'http://127.0.0.1:11434'
	});
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) {
			if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
		}
	}, state);

	let releaseClarification!: () => void;
	const clarification = new Promise<void>((resolve) => (releaseClarification = resolve));
	const requests: { action: string; selectedText: string; documentKind: string }[] = [];
	await page.route('**/api/revise', async (route) => {
		const { action, selectedText, documentKind } = route.request().postDataJSON();
		requests.push({ action, selectedText, documentKind });
		if (action === 'clarify') await clarification;
		await route.fulfill({
			json: { ok: true, via: 'llm', text: action === 'shorten' ? shorter : late }
		});
	});

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const letter = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
	const editor = letter.locator('.tiptap');
	const first = editor.locator('p').first();
	await expect(first).toHaveText(original);

	await selectPassage(first);
	await letter.getByRole('button', { name: 'Shorten', exact: true }).click();
	await expect.poll(() => requests.length).toBe(1);
	await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toBeVisible();
	await expect(editor).not.toContainText(shorter);
	await letter.getByRole('button', { name: 'Apply rewrite' }).press('Enter');
	await expect(first.locator('strong')).toHaveText(shorter);
	await expect(editor.locator('p').last()).toHaveText(adjacent);
	await editor.press('Control+z');
	await expect(first).toHaveText(original);

	await selectPassage(first);
	const clarify = letter.getByRole('button', { name: 'Clarify', exact: true });
	await clarify.press('Enter');
	await expect.poll(() => requests.length).toBe(2);
	await selectPassage(editor.locator('p').last());
	const response = page.waitForResponse('**/api/revise');
	releaseClarification();
	await response;
	await expect(
		letter.getByText('The draft or selection changed. Rewrite the passage again.')
	).toBeVisible();
	await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toHaveCount(0);
	await expect(first).toHaveText(original);
	await expect(editor.locator('p').last()).toHaveText(adjacent);
	expect(requests).toEqual([
		{ action: 'shorten', selectedText: original, documentKind: 'letter' },
		{ action: 'clarify', selectedText: original, documentKind: 'letter' }
	]);
});

test('a returned clarification cannot replace a figure in the editor preview', async ({ page }) => {
	const original = 'I cut billing API latency by 20%.';
	const state = axeManualStudioDraftState('light');
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]);
	app.letterHtml = `<p>${original}</p>`;
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([app]);
	state[AXE_STORAGE_KEYS.connection] = JSON.stringify({
		kind: 'local',
		provider: 'ollama',
		status: 'ready',
		model: 'fixture-local',
		baseUrl: 'http://127.0.0.1:11434'
	});
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
	}, state);
	await page.route('**/api/revise', (route) =>
		route.fulfill({ json: { ok: true, via: 'llm', text: 'I cut billing API latency by 40%.' } })
	);

	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const letter = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
	const paragraph = letter.locator('.tiptap p').first();
	await expect(paragraph).toHaveText(original);
	await selectPassage(paragraph);
	await letter.getByRole('button', { name: 'Clarify', exact: true }).press('Enter');
	await expect(
		letter.getByText('The draft is unchanged. No usable rewrite was returned.')
	).toBeVisible();
	await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toHaveCount(0);
	await expect(paragraph).toHaveText(original);
});
