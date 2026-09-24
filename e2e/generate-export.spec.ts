import { expect, test } from '@playwright/test';

test.describe('Generate → edit → export (Manual)', () => {
	test('deterministic CV + letter generate shows edit and export chrome', async ({ page }) => {
		await page.goto('/setup/ai', { waitUntil: 'networkidle' });
		await page.getByRole('button', { name: /Manual only/i }).click();
		await page.getByRole('button', { name: 'Enter studio' }).click();
		await expect(page).toHaveURL(/\/app/, { timeout: 15_000 });

		const appId = 'e2e-generate-app';
		await page.evaluate(
			({ appId }) => {
				localStorage.setItem(
					'intro-profile-v1',
					JSON.stringify({
						id: 'e2e-profile',
						updatedAt: new Date().toISOString(),
						identity: {
							fullName: 'Jane Doe',
							headline: 'Platform Engineer',
							email: 'jane@example.com'
						},
						summary: 'Builds reliable platforms.',
						experience: [
							{
								id: 'e1',
								title: 'SWE',
								company: 'Acme Cloud',
								bullets: ['Shipped the billing API']
							}
						],
						education: [],
						skills: ['TypeScript', 'platform'],
						languages: ['English'],
						links: [],
						rawSources: [],
						needsUserInput: []
					})
				);
				localStorage.setItem(
					'intro-applications-v1',
					JSON.stringify([
						{
							id: appId,
							createdAt: new Date().toISOString(),
							updatedAt: new Date().toISOString(),
							label: 'Platform Engineer · Acme Cloud',
							job: {
								source: 'paste',
								rawText: 'Acme Cloud is hiring a Platform Engineer. We build data platforms.',
								companyName: 'Acme Cloud',
								jobTitle: 'Platform Engineer',
								keywords: ['platform', 'TypeScript']
							},
							companyFacts: [
								{
									id: 'f1',
									claim: 'Acme Cloud builds data platforms.',
									sourceType: 'job_post',
									status: 'approved',
									via: 'deterministic'
								}
							],
							outputs: ['cv', 'letter'],
							status: 'ready_to_generate',
							lang: 'en',
							templateId: 'harvard-college',
							letterTemplateId: 'harvard-mcs'
						}
					])
				);
			},
			{ appId }
		);

		await page.goto(`/app/applications/${appId}`, { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { name: /Platform Engineer/i })).toBeVisible();
		await expect(page.getByRole('group', { name: /Application language/i })).toBeVisible();

		await page.getByRole('button', { name: /^Generate CV$/i }).click();
		await expect(page.locator('.status-note[data-tone="ok"]').first()).toBeVisible({
			timeout: 30_000
		});

		await page.getByRole('button', { name: /^Generate letter$/i }).click();
		await expect(page.locator('.status-note[data-tone="ok"]').first()).toContainText(
			/deterministic|ready|generated/i,
			{ timeout: 30_000 }
		);

		await expect(page.getByRole('heading', { name: /Refine and download/i })).toBeVisible();
		await expect(page.getByRole('heading', { name: /^CV draft$/i })).toBeVisible();
		await expect(page.getByRole('heading', { name: /^Letter draft$/i })).toBeVisible();

		// Dual-column export chrome (3 DOCX/PDF/Print pairs would be 6 buttons)
		await expect(page.getByRole('button', { name: 'DOCX' })).toHaveCount(2);
		await expect(page.getByRole('button', { name: 'PDF' })).toHaveCount(2);
		await expect(page.getByRole('button', { name: 'Print' })).toHaveCount(2);
	});
});
