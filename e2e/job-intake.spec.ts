import { expect, test, type Page } from '@playwright/test';

const jobUrl = 'https://example.com/jobs';
const posting = 'Rota Azul seeks a Data Analyst to reconcile sales and inventory reports.';

const locales = [
	{
		lang: 'en',
		url: 'Job post URL',
		paste: 'Job description (paste fallback)',
		next: 'Next',
		timeout: 'The job page took too long to load.',
		tooLarge: 'The job page is too large to import.',
		blocked: 'Intro can only read permitted public web pages.',
		proxy: 'Intro cannot verify arbitrary URLs through this network proxy.',
		mismatch: 'The page did not match the requested vacancy.',
		ambiguous: 'The page contains conflicting vacancies. Open the individual job instead.',
		pasteInstead: 'Paste the job description instead.',
		recovery: 'Try again or paste the job description.',
		recovered: 'Using the pasted job description.',
		locationConflict:
			'The board and job description list different locations. Check the location before applying.'
	},
	{
		lang: 'pt',
		url: 'URL do anúncio',
		paste: 'Descrição da vaga (cole se a URL falhar)',
		next: 'Próximo',
		timeout: 'A página da vaga demorou demais para carregar.',
		tooLarge: 'A página da vaga é grande demais para importar.',
		blocked: 'O Intro só pode ler páginas públicas permitidas.',
		proxy: 'O Intro não pode verificar URLs arbitrárias por meio deste proxy de rede.',
		mismatch: 'A página não corresponde à vaga solicitada.',
		ambiguous: 'A página contém vagas conflitantes. Abra a vaga individual.',
		pasteInstead: 'Cole a descrição da vaga.',
		recovery: 'Tente novamente ou cole a descrição da vaga.',
		recovered: 'Usamos a descrição da vaga que você colou.',
		locationConflict:
			'O portal e a descrição da vaga informam locais diferentes. Confira o local antes de se candidatar.'
	}
] as const;

async function seedIntake(page: Page, lang: 'en' | 'pt') {
	await page.addInitScript((lang) => {
		localStorage.setItem('intro-studio-lang-v1', lang);
		localStorage.setItem(
			'intro-ai-connection-v1',
			JSON.stringify({ kind: 'manual', provider: 'manual', status: 'manual' })
		);
		localStorage.setItem(
			`intro-profile-v1:${lang}`,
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
	}, lang);
}

for (const copy of locales) {
	test(`retains conflicting board location notice in ${copy.lang}`, async ({ page }) => {
		await seedIntake(page, copy.lang);
		await page.route('**/api/job/ingest', (route) =>
			route.fulfill({
				json: {
					ok: true,
					job: {
						source: 'url',
						url: jobUrl,
						rawText: posting,
						jobTitle: 'Data Analyst',
						keywords: []
					},
					facts: [],
					outcome: { source: 'url', assistance: 'off', locationConflict: true }
				}
			})
		);
		await page.goto('/app/applications/new', { waitUntil: 'networkidle' });
		await page.getByRole('textbox', { name: copy.url, exact: true }).fill(jobUrl);
		await page.getByRole('button', { name: copy.next, exact: true }).click();
		const status = page.locator('[data-job-import="url"]');
		await expect(status).toContainText(copy.locationConflict);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(status).toContainText(copy.locationConflict);
	});

	for (const reason of [
		{ code: 'timeout', label: copy.timeout, next: copy.recovery },
		{ code: 'response_too_large', label: copy.tooLarge, next: copy.pasteInstead },
		{ code: 'blocked_url', label: copy.blocked, next: copy.pasteInstead },
		{ code: 'public_proxy_unavailable', label: copy.proxy, next: copy.pasteInstead },
		{ code: 'posting_mismatch', label: copy.mismatch, next: copy.pasteInstead },
		{ code: 'ambiguous_posting', label: copy.ambiguous, next: copy.pasteInstead }
	] as const) {
		test(`explains job import failure ${reason.code} and restores paste recovery in ${copy.lang}`, async ({
			page
		}) => {
			await seedIntake(page, copy.lang);

			const requests: { url?: string; text?: string }[] = [];
			await page.route('**/api/job/ingest', async (route) => {
				const inputs = route.request().postDataJSON();
				requests.push(inputs);
				if (!inputs.text) {
					await route.fulfill({ status: 422, json: { ok: false, code: reason.code } });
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
						outcome: { source: 'paste_fallback', fetchFailure: reason.code, assistance: 'off' }
					}
				});
			});
			await page.goto('/app/applications/new', { waitUntil: 'networkidle' });
			const url = page.getByRole('textbox', { name: copy.url, exact: true });
			await url.fill(jobUrl);
			await page.getByRole('button', { name: copy.next, exact: true }).click();
			const error = page.locator('#wizard-action-error');
			await expect(error).toContainText(reason.label);
			await expect(error).toContainText(reason.next);

			await expect(url).toHaveValue(jobUrl);
			await page.getByRole('textbox', { name: copy.paste, exact: true }).fill(posting);
			await page.getByRole('button', { name: copy.next, exact: true }).click();
			const recovered = page.locator('[data-job-import="paste_fallback"]');
			await expect(recovered).toContainText(reason.label);
			expect(requests.map(({ url, text }) => [url, text])).toEqual([
				[jobUrl, undefined],
				[jobUrl, posting]
			]);

			await page.reload({ waitUntil: 'networkidle' });
			await expect(recovered).toContainText(reason.label);
			await expect(recovered).toContainText(copy.recovered);
		});
	}
}

test('drops an obsolete job import when the posting URL is edited while loading', async ({
	page
}) => {
	await seedIntake(page, 'en');
	const nextUrl = 'https://example.com/jobs/data-analyst';
	let firstRequestStarted!: () => void;
	let releaseFirst!: () => void;
	const firstRequest = new Promise<void>((resolve) => (firstRequestStarted = resolve));
	const waitForEdit = new Promise<void>((resolve) => (releaseFirst = resolve));
	await page.route('**/api/job/ingest', async (route) => {
		const { url } = route.request().postDataJSON();
		const obsolete = url === jobUrl;
		if (obsolete) {
			firstRequestStarted();
			await waitForEdit;
		}
		await route
			.fulfill({
				json: {
					ok: true,
					job: {
						source: 'url',
						url,
						rawText: posting,
						jobTitle: obsolete ? 'Old Posting' : 'Data Analyst',
						keywords: []
					},
					facts: [],
					outcome: { source: 'url', assistance: 'off' }
				}
			})
			.catch((error) => {
				// A cancelled fetch need not have a live response channel.
				if (!obsolete) throw error;
			});
	});

	await page.goto('/app/applications/new', { waitUntil: 'networkidle' });
	const url = page.getByRole('textbox', { name: 'Job post URL', exact: true });
	const next = page.getByRole('button', { name: 'Next', exact: true });
	await url.fill(jobUrl);
	await next.click();
	await firstRequest;
	try {
		await url.fill(nextUrl);
		await expect(next).toBeEnabled({ timeout: 4_000 });
		await expect(url).toHaveValue(nextUrl);
	} finally {
		releaseFirst();
	}

	await next.click();
	await expect(page.locator('[data-job-import="url"]')).toBeVisible();
	await page.reload({ waitUntil: 'networkidle' });
	const draft = await page.evaluate(() =>
		JSON.parse(sessionStorage.getItem('intro-application-wizard-v1') ?? '{}')
	);
	expect(draft).toMatchObject({ jobUrl: nextUrl, job: { url: nextUrl, jobTitle: 'Data Analyst' } });
});
