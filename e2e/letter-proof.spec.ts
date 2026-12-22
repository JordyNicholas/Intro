import { expect, test } from '@playwright/test';
import {
	APPLICATIONS_STORAGE_KEY,
	createApplication,
	type Application
} from '../src/lib/domain/application';
import { emptyProfile } from '../src/lib/domain/profile';
import { profileStorageKey } from '../src/lib/profile/slots';
import { deriveApplicationJobSpec } from '../src/lib/job/application-job-spec';
import { completeFitReview, getFitReview } from '../src/lib/fit/review';
import { tailorReviseCopy } from '../src/lib/ui/tailor-revise-view';

for (const lang of ['en', 'pt'] as const) {
	test(`explicit letter proof remains separate and a withdrawn choice cannot replace a saved letter (${lang})`, async ({
		page
	}) => {
		const en = lang === 'en';
		const source = en
			? 'Led a PostgreSQL database upgrade with Amazon Aurora, reducing reporting latency by 35%.'
			: 'Liderou a atualização do banco PostgreSQL no Amazon Aurora, reduzindo a latência de relatórios em 35%.';
		const term = en ? 'SQL and NoSQL databases' : 'Bancos SQL e NoSQL';
		const profile = emptyProfile({
			id: 'sample-profile',
			identity: { fullName: 'Alex Example' },
			experience: [
				{
					id: 'owner',
					company: 'Example Studio',
					title: 'Developer',
					start: '2020',
					end: '2024',
					bullets: [source]
				}
			]
		});
		const job = {
			source: 'paste' as const,
			jobTitle: en ? 'Platform Engineer' : 'Engenharia de Plataforma',
			companyName: 'Target Studio',
			rawText: term,
			keywords: []
		};
		const app = createApplication({
			job,
			profileId: profile.id,
			lang,
			outputs: ['cv', 'letter'],
			fit: true,
			letterTemplateId: en ? 'harvard-mcs' : 'br-formal',
			jobSpec: { ...deriveApplicationJobSpec(job), mustHave: [term], keywords: [], edited: true }
		});
		app.fitReview = {
			decisions: getFitReview(app, profile).rows.map(({ fingerprint }) => ({
				fingerprint,
				disposition: 'partial',
				note: 'SQL only.'
			}))
		};
		app.fitReview = completeFitReview(getFitReview(app, profile)) ?? undefined;
		expect(app.fitReview?.completedFingerprint).toBeTruthy();
		const prior = '<p>Prior saved letter</p>';
		app.letterHtml = prior;
		const seed = {
			'intro-studio-lang-v1': lang,
			'intro-ai-connection-v1': JSON.stringify({
				kind: 'manual',
				provider: 'manual',
				status: 'manual'
			}),
			[profileStorageKey(lang)]: JSON.stringify(profile),
			[APPLICATIONS_STORAGE_KEY]: JSON.stringify([app])
		};
		await page.addInitScript((entries) => {
			for (const [key, value] of Object.entries(entries)) {
				if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
			}
		}, seed);
		const saved = () =>
			page.evaluate(
				(key) => JSON.parse(localStorage.getItem(key)!)[0] as Application,
				APPLICATIONS_STORAGE_KEY
			);
		const copy = tailorReviseCopy(lang);
		await page.goto(`/app/applications/${app.id}`, { waitUntil: 'networkidle' });
		const region = page.getByRole('region', {
			name: en ? 'Cover letter evidence' : 'Evidência para a carta'
		});
		const use = region.getByRole('button', { name: en ? 'Use in cover letter' : 'Usar na carta' });
		const remove = region.getByRole('button', {
			name: en ? 'Remove selection' : 'Remover seleção'
		});
		await expect(use).toBeVisible();
		await use.click();
		await expect(remove).toBeVisible();
		await expect.poll(async () => (await saved()).letterProofIntent?.ownerId).toBe('owner');
		expect((await saved()).fitReview).toEqual(app.fitReview);
		const workspace = page.getByRole('group', {
			name: en ? 'Application workspace' : 'Áreas da candidatura'
		});
		await workspace.getByRole('button', { name: en ? 'Fit' : 'Aderência', exact: true }).click();
		await expect(remove).toBeVisible();
		await workspace.getByRole('button', { name: en ? 'Draft' : 'Rascunho', exact: true }).click();
		await expect(remove).toBeVisible();
		await page.reload({ waitUntil: 'networkidle' });
		await expect(
			region.getByText(en ? 'Passage to include:' : 'Trecho que será incluído:', { exact: false })
		).toBeVisible();
		const clicked = page.getByRole('button', { name: copy.regenerateLetter });
		async function generate() {
			await clicked.click();
			await page
				.getByRole('dialog')
				.getByRole('button', { name: copy.replaceDraft, exact: true })
				.click();
		}
		await generate();
		await expect.poll(async () => (await saved()).letterHtml).toContain(source);
		const first = await saved();
		expect(first.letterVia).toBe('deterministic');
		await expect(
			page.getByText(
				en
					? 'Letter built with the selected evidence, without AI rewriting.'
					: 'Carta montada com a evidência selecionada, sem reescrita por IA.'
			)
		).toBeVisible();
		expect(first.fitReview).toEqual(app.fitReview);
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		let received!: () => void;
		const request = new Promise<void>((resolve) => {
			received = resolve;
		});
		let calls = 0;
		await page.route('**/api/generate/letter', async (route) => {
			calls++;
			const response = await route.fetch();
			received();
			await held;
			await route.fulfill({ response });
		});
		await generate();
		await request;
		try {
			await remove.click();
			await expect.poll(async () => (await saved()).letterProofIntent).toBeUndefined();
		} finally {
			release();
		}
		await expect(
			page.getByText(
				en
					? 'The draft was not replaced because the application changed.'
					: 'O rascunho não foi substituído porque a candidatura mudou.'
			)
		).toBeVisible();
		expect((await saved()).letterHtml).toBe(first.letterHtml);
		expect((await saved()).fitReview).toEqual(app.fitReview);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(use).toBeVisible();

		// A corrupt old intent survives decoding as a visible blocker.
		await page.evaluate((key) => {
			const [record] = JSON.parse(localStorage.getItem(key)!);
			record.letterProofIntent = { version: 999 };
			localStorage.setItem(key, JSON.stringify([record]));
		}, APPLICATIONS_STORAGE_KEY);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(
			region.getByText(
				en
					? 'The selection is no longer available. Review the evidence or remove the selection before generating.'
					: 'A seleção não está mais disponível. Revise a evidência ou remova a seleção antes de gerar.'
			)
		).toBeVisible();
		await generate();
		await expect(
			page.getByText(
				en
					? 'Review or remove the selected cover letter evidence.'
					: 'Revise ou remova a evidência selecionada para a carta.'
			)
		).toBeVisible();
		expect(calls).toBe(1);
		expect((await saved()).letterHtml).toBe(first.letterHtml);
		await remove.click();
		await expect.poll(async () => (await saved()).letterProofIntent).toBeUndefined();
	});
}
