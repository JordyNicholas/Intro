import { expect, test } from '@playwright/test';
import { APPLICATIONS_STORAGE_KEY, type Application } from '../src/lib/domain/application';
import type { Profile } from '../src/lib/domain/profile';
import { profileStorageKey } from '../src/lib/profile/slots';
import { AXE_SAMPLE_APP_ID, axeManualStudioState } from '../src/lib/testing/axe-routes';
import { tailorReviseCopy } from '../src/lib/ui/tailor-revise-view';

const oldDraft = '<p>Existing user draft to keep</p>';
const en = tailorReviseCopy('en');

for (const kind of ['cv', 'letter'] as const) {
	test(`keeps the prior ${kind} when saved evidence changes while generation is running`, async ({
		page
	}) => {
		const state = axeManualStudioState('light');
		const [app] = JSON.parse(state[APPLICATIONS_STORAGE_KEY]!) as Application[];
		const prior = kind === 'cv' ? { ...app, cvHtml: oldDraft } : { ...app, letterHtml: oldDraft };
		state[APPLICATIONS_STORAGE_KEY] = JSON.stringify([prior]);
		await page.addInitScript((entries) => {
			for (const [key, value] of Object.entries(entries)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		}, state);

		let release!: () => void;
		const held = new Promise<void>((resolve) => (release = resolve));
		let serverResult!: (receipt: unknown) => void;
		const received = new Promise<unknown>((resolve) => (serverResult = resolve));
		await page.route(`**/api/generate/${kind}`, async (route) => {
			const response = await route.fetch();
			const body = await response.json();
			serverResult(body.draftApproval);
			await held;
			await route.fulfill({ response });
		});

		await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
		const generate = page.getByRole('button', {
			name: kind === 'cv' ? en.regenerateCv : en.regenerateLetter
		});
		await generate.click();
		await page
			.getByRole('dialog')
			.getByRole('button', { name: en.replaceDraft, exact: true })
			.click();
		const receipt = await received;
		try {
			expect(receipt).toMatchObject({ version: 1, applicationId: AXE_SAMPLE_APP_ID });
			if (kind === 'cv') {
				await page.evaluate((key) => {
					const record = JSON.parse(localStorage.getItem(key)!) as Profile;
					record.experience[0]!.start = '2020';
					localStorage.setItem(key, JSON.stringify(record));
				}, profileStorageKey('en'));
			} else {
				await page.evaluate((key) => {
					const [record] = JSON.parse(localStorage.getItem(key)!) as Application[];
					record!.companyFacts[0]!.status = 'rejected';
					localStorage.setItem(key, JSON.stringify([record]));
				}, APPLICATIONS_STORAGE_KEY);
			}
		} finally {
			release();
		}
		await expect(
			page.getByText('The draft was not replaced because the application changed.')
		).toBeVisible();
		const saved = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!)[0] as Application,
			APPLICATIONS_STORAGE_KEY
		);
		expect(kind === 'cv' ? saved.cvHtml : saved.letterHtml).toBe(oldDraft);
		if (kind === 'letter') expect(saved.companyFacts[0]?.status).toBe('rejected');
	});
}

for (const kind of ['cv', 'letter'] as const) {
	test(`keeps saved ${kind} when the AI connection disappears before regeneration`, async ({
		page
	}) => {
		const state = axeManualStudioState('light');
		const [app] = JSON.parse(state[APPLICATIONS_STORAGE_KEY]!) as Application[];
		state[APPLICATIONS_STORAGE_KEY] = JSON.stringify([
			{ ...app, cvHtml: oldDraft, letterHtml: oldDraft }
		]);
		await page.addInitScript((entries) => {
			for (const [key, value] of Object.entries(entries)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		}, state);
		await page.goto(`/app/applications/${AXE_SAMPLE_APP_ID}`, { waitUntil: 'networkidle' });
		await expect(
			page.getByRole('button', { name: kind === 'cv' ? en.regenerateCv : en.regenerateLetter })
		).toBeVisible();
		await page.evaluate(() => localStorage.removeItem('intro-ai-connection-v1'));
		await page
			.getByRole('button', { name: kind === 'cv' ? en.regenerateCv : en.regenerateLetter })
			.click();
		const [response] = await Promise.all([
			page.waitForResponse(`**/api/generate/${kind}`),
			page.getByRole('dialog').getByRole('button', { name: en.replaceDraft, exact: true }).click()
		]);
		expect(response.status()).toBe(409);
		expect(await response.json()).toMatchObject({ ok: false, code: 'ai_provider_required' });
		await expect(
			page.getByText(
				'Connect and verify an AI provider before tailoring. Your saved draft was preserved.'
			)
		).toBeVisible();
		const saved = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key)!)[0] as Application,
			APPLICATIONS_STORAGE_KEY
		);
		expect(saved.cvHtml).toBe(oldDraft);
		expect(saved.letterHtml).toBe(oldDraft);
	});
}
