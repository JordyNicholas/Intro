import { expect, test, type Locator, type Route } from '@playwright/test';
import { STUDIO_LANG_STORAGE_KEY } from '../src/lib/ux/studio-lang';
import {
	AXE_SAMPLE_APP_ID,
	AXE_STORAGE_KEYS,
	axeManualStudioDraftState
} from '../src/lib/testing/axe-routes';

test.use({ baseURL: 'http://127.0.0.1:4318' });

async function replyWithRewrite(route: Route, text: string, held?: Promise<void>) {
	// Use the real route to create the approval receipt, without a live provider.
	const request = route.request().postDataJSON();
	const response = await route.fetch({
		postData: JSON.stringify({ ...request, connection: null })
	});
	const body = await response.json();
	expect(body).toMatchObject({
		ok: true,
		draftApproval: { version: 1, applicationId: AXE_SAMPLE_APP_ID }
	});
	await held;
	await route.fulfill({ response, json: { ...body, via: 'llm', text } });
}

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
		await replyWithRewrite(
			route,
			action === 'shorten' ? shorter : late,
			action === 'clarify' ? clarification : undefined
		);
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
	// Another tab can change the persisted studio language without changing this draft's pin.
	await page.evaluate((key) => localStorage.setItem(key, 'pt'), STUDIO_LANG_STORAGE_KEY);
	await letter.getByRole('button', { name: 'Apply rewrite' }).press('Enter');
	await page.evaluate((key) => localStorage.setItem(key, 'en'), STUDIO_LANG_STORAGE_KEY);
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
		replyWithRewrite(route, 'I cut billing API latency by 40%.')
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

for (const changeAt of ['response', 'apply'] as const) {
	test(`does not apply a rewrite when saved evidence changes before ${changeAt}`, async ({
		page
	}) => {
		const original = 'I built the billing API with TypeScript.';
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

		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		await page.route('**/api/revise', (route) =>
			replyWithRewrite(
				route,
				'I built the TypeScript billing API.',
				changeAt === 'response' ? held : undefined
			)
		);
		await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
		const letter = page
			.getByRole('heading', { name: 'Letter draft', exact: true })
			.locator('../..');
		const paragraph = letter.locator('.tiptap p').first();
		await expect(paragraph).toHaveText(original);
		await selectPassage(paragraph);
		const outgoing = page.waitForRequest('**/api/revise');
		await letter.getByRole('button', { name: 'Shorten', exact: true }).press('Enter');
		await outgoing;
		if (changeAt === 'apply')
			await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toBeVisible();
		try {
			await page.evaluate(
				({ keys, changeAt }) => {
					if (changeAt === 'response') {
						const profile = JSON.parse(localStorage.getItem(keys.profile)!);
						profile.experience[0].start = '2020';
						localStorage.setItem(keys.profile, JSON.stringify(profile));
					} else {
						const [app] = JSON.parse(localStorage.getItem(keys.applications)!);
						app.companyFacts[0].status = 'rejected';
						localStorage.setItem(keys.applications, JSON.stringify([app]));
					}
				},
				{ keys: AXE_STORAGE_KEYS, changeAt }
			);
		} finally {
			release();
		}
		if (changeAt === 'apply')
			await letter.getByRole('button', { name: 'Apply rewrite' }).press('Enter');
		await expect(
			page.getByText('The draft or selection changed. Rewrite the passage again.')
		).toBeVisible();
		await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toHaveCount(0);
		await expect(paragraph).toHaveText(original);
		const saved = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!)[0],
			AXE_STORAGE_KEYS.applications
		);
		expect(saved.letterHtml).toBe(app.letterHtml);
		if (changeAt === 'apply') expect(saved.companyFacts[0].status).toBe('rejected');
	});
}
