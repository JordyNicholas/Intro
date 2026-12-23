import { expect, test, type Locator, type Route } from '@playwright/test';
import { parse } from 'valibot';
import { ApplicationSchema } from '../src/lib/domain/application';
import { ProfileSchema } from '../src/lib/domain/profile';
import { buildDraftApproval } from '../src/lib/fit/draft-approval';
import { withReviewedFit } from '../src/lib/testing/fit-review';
import {
	AXE_SAMPLE_APP_ID,
	AXE_STORAGE_KEYS,
	axeManualStudioDraftState
} from '../src/lib/testing/axe-routes';

test.use({ baseURL: 'http://127.0.0.1:4318' });
const STUDIO_LANG_STORAGE_KEY = 'intro-studio-lang-v1';

async function replyWithRewrite(route: Route, text: string, held?: Promise<void>) {
	// This deliberately adversarial browser reply uses the same approval contract
	// as the endpoint, not a successful provider-free rewrite.
	const request = route.request().postDataJSON();
	const approval = await buildDraftApproval(
		parse(ApplicationSchema, request.application),
		parse(ProfileSchema, request.profile)
	);
	if (!approval.ok) throw new Error('The fixture must have a current Fit receipt.');
	expect(approval.snapshot.receipt).toMatchObject({ version: 1, applicationId: AXE_SAMPLE_APP_ID });
	await held;
	await route.fulfill({
		json: { ok: true, draftApproval: approval.snapshot.receipt, via: 'llm', text }
	});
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

test('a lost AI connection blocks rewrites without changing the saved draft', async ({ page }) => {
	const original = 'I built the billing API with TypeScript.';
	const state = axeManualStudioDraftState('light');
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]);
	app.letterHtml = `<p>${original}</p>`;
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([app]);
	state[AXE_STORAGE_KEYS.connection] = JSON.stringify({
		kind: 'local',
		provider: 'ollama',
		status: 'ready',
		model: 'fixture-local'
	});
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
	}, state);
	// The saved connection can disappear after the editor has rendered its controls.
	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const letter = page.getByRole('heading', { name: 'Letter draft', exact: true }).locator('../..');
	const paragraph = letter.locator('.tiptap p').first();
	await expect(paragraph).toHaveText(original);
	await selectPassage(paragraph);
	await page.evaluate((key) => localStorage.removeItem(key), AXE_STORAGE_KEYS.connection);
	const [response] = await Promise.all([
		page.waitForResponse('**/api/revise'),
		letter.getByRole('button', { name: 'Shorten', exact: true }).press('Enter')
	]);
	expect(response.status()).toBe(409);
	const result = await response.json();
	expect(result).toMatchObject({ ok: false, code: 'ai_provider_required' });
	expect(result).not.toHaveProperty('text');
	await expect(
		letter.getByText(
			'Connect and verify an AI provider before tailoring. Your saved draft was preserved.'
		)
	).toBeVisible();
	await expect(letter.getByRole('heading', { name: 'Review rewrite' })).toHaveCount(0);
	await expect(paragraph).toHaveText(original);
	expect(
		await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!)[0].letterHtml,
			AXE_STORAGE_KEYS.applications
		)
	).toBe(app.letterHtml);
});

test('a forged CV rewrite cannot preview an accomplishment from another role', async ({ page }) => {
	const original = 'Maintained the internal billing API and reviewed its release notes.';
	const foreign = 'Built the payment gateway and maintained its deployment pipeline.';
	const state = axeManualStudioDraftState('light');
	const profile = parse(ProfileSchema, JSON.parse(state[AXE_STORAGE_KEYS.profile]));
	profile.experience[0].bullets.push(original);
	profile.experience.push({
		id: 'other',
		company: 'Elsewhere',
		title: 'Engineer',
		bullets: [foreign]
	});
	const [app] = JSON.parse(state[AXE_STORAGE_KEYS.applications]);
	app.cvHtml = `<p>${original}</p>`;
	state[AXE_STORAGE_KEYS.profile] = JSON.stringify(profile);
	state[AXE_STORAGE_KEYS.applications] = JSON.stringify([
		withReviewedFit(parse(ApplicationSchema, app), profile)
	]);
	state[AXE_STORAGE_KEYS.connection] = JSON.stringify({
		kind: 'local',
		provider: 'ollama',
		status: 'ready',
		model: 'fixture-local'
	});
	await page.addInitScript((entries) => {
		for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
	}, state);
	await page.route('**/api/revise', (route) => replyWithRewrite(route, foreign));
	await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
	const cv = page.getByRole('heading', { name: 'CV draft', exact: true }).locator('../..');
	const paragraph = cv.locator('.tiptap p').first();
	await expect(paragraph).toHaveText(original);
	await selectPassage(paragraph);
	await cv.getByRole('button', { name: 'Shorten', exact: true }).press('Enter');
	await expect(
		page.getByText('Rewrite failed grounding checks — kept your original text.')
	).toBeVisible();
	await expect(cv.getByRole('heading', { name: 'Review rewrite' })).toHaveCount(0);
	await expect(paragraph).toHaveText(original);
	expect(
		await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!)[0].cvHtml,
			AXE_STORAGE_KEYS.applications
		)
	).toBe(app.cvHtml);
});
