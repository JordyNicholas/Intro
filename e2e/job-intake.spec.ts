import { expect, test } from '@playwright/test';

const jobUrl = 'https://example.com/jobs';
const posting = 'Rota Azul seeks a Data Analyst to reconcile sales and inventory reports.';

const locales = [
	{
		lang: 'en',
		url: 'Job post URL',
		paste: 'Job description (paste fallback)',
		next: 'Next',
		timeout: 'The job page took too long to load.',
		recovery: 'Try again or paste the job description.',
		recovered: 'Using the pasted job description.'
	},
	{
		lang: 'pt',
		url: 'URL do anúncio',
		paste: 'Descrição da vaga (cole se a URL falhar)',
		next: 'Próximo',
		timeout: 'A página da vaga demorou demais para carregar.',
		recovery: 'Tente novamente ou cole a descrição da vaga.',
		recovered: 'Usamos a descrição da vaga que você colou.'
	}
] as const;

for (const copy of locales) {
	test(`explains a job URL timeout and restores paste recovery in ${copy.lang}`, async ({
		page
	}) => {
		await page.addInitScript((lang) => {
			localStorage.setItem('intro-studio-lang-v1', lang);
			localStorage.setItem(
				'intro-ai-connection-v1',
				JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
			);
			localStorage.setItem(
				'intro-profile-v1',
				JSON.stringify({
					id: 'fixture',
					updatedAt: '2026-12-03T12:00:00.000Z',
					identity: { fullName: 'Alex Rivera' },
					experience: [{ id: 'role', company: 'Example Works', title: 'Analyst', bullets: [] }],
					education: [],
					skills: [],
					languages: [],
					links: [],
					rawSources: [],
					needsUserInput: []
				})
			);
		}, copy.lang);

		const requests: { url?: string; text?: string }[] = [];
		await page.route('**/api/job/ingest', async (route) => {
			const inputs = route.request().postDataJSON();
			requests.push(inputs);
			if (!inputs.text) {
				await route.fulfill({ status: 422, json: { ok: false, code: 'timeout' } });
				return;
			}
			await route.fulfill({
				json: {
					ok: true,
					job: {
						source: 'paste',
						url: jobUrl,
						rawText: posting,
						jobTitle: 'Data Analyst',
						keywords: []
					},
					facts: [],
					outcome: { source: 'paste_fallback', fetchFailure: 'timeout', assistance: 'off' }
				}
			});
		});
		await page.goto('/app/applications/new', { waitUntil: 'networkidle' });
		const url = page.getByRole('textbox', { name: copy.url, exact: true });
		await url.fill(jobUrl);
		await page.getByRole('button', { name: copy.next, exact: true }).click();
		const error = page.locator('#wizard-action-error');
		await expect(error).toContainText(copy.timeout);
		await expect(error).toContainText(copy.recovery);

		await expect(url).toHaveValue(jobUrl);
		await page.getByRole('textbox', { name: copy.paste, exact: true }).fill(posting);
		await page.getByRole('button', { name: copy.next, exact: true }).click();
		const recovered = page.locator('[data-job-import="paste_fallback"]');
		await expect(recovered).toContainText(copy.timeout);
		expect(requests.map(({ url, text }) => [url, text])).toEqual([
			[jobUrl, undefined],
			[jobUrl, posting]
		]);

		await page.reload({ waitUntil: 'networkidle' });
		await expect(recovered).toContainText(copy.timeout);
		await expect(recovered).toContainText(copy.recovered);
	});
}
