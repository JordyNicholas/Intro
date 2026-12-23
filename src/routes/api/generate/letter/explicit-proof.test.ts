import { expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createApplication, parseApplicationRecord } from '$lib/domain/application';
import { renderExplicitLetterProof } from '$lib/letter/build';
import { CURATED_LETTER_TEMPLATES } from '$lib/domain/letter-template';
import { emptyProfile } from '$lib/domain/profile';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { recordLetterProofIntent } from '$lib/fit/letter-proof-intent';
import { cvExperienceOptions } from '$lib/cv/experience-plan';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { resolveProvider } from '$lib/ai/registry';
import { downloadLetterPdf } from '$lib/letter/export';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn(() => {
		throw new Error('Provider must not replace user proof');
	})
}));
vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

it.each(['en', 'pt'] as const)(
	'renders one separately approved partial accomplishment (%s)',
	async (lang) => {
		const en = lang === 'en';
		const source = en
			? 'Led a PostgreSQL database upgrade with Amazon Aurora, reducing reporting latency by 35%.'
			: 'Liderou a atualização do banco PostgreSQL no Amazon Aurora, reduzindo a latência de relatórios em 35%.';
		const other = en
			? 'Built a PostgreSQL integration to process 500 records.'
			: 'Criou uma integração PostgreSQL para processar 500 registros.';
		const profile = emptyProfile({
			identity: { fullName: 'Alex Example' },
			experience: [
				{
					id: 'first',
					title: 'Analyst',
					company: 'Example Studio',
					start: '2018',
					end: '2020',
					bullets: [other]
				},
				{
					id: 'owner',
					title: 'Developer',
					company: 'Example Studio',
					start: '2020',
					end: '2024',
					bullets: [source]
				}
			]
		});
		const term = en ? 'SQL and NoSQL databases' : 'Bancos SQL e NoSQL';
		const job = {
			source: 'paste' as const,
			jobTitle: en ? 'Platform Engineer' : 'Engenharia de Plataforma',
			companyName: 'Target Studio',
			rawText: term,
			keywords: []
		};
		const app = createApplication({
			job,
			outputs: ['cv', 'letter'],
			fit: true,
			lang,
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
		const approval = await buildDraftApproval(app, profile);
		if (!approval.ok) throw new Error(approval.code);
		const { snapshot } = approval;
		const reference = snapshot.candidate.find(({ text }) => text === source)!;
		const intent = recordLetterProofIntent(snapshot, {
			decisionFingerprint: snapshot.decisions[0]!.fingerprint,
			evidenceId: reference.id,
			evidenceRevision: reference.revision,
			section: 'experience',
			ownerId: 'owner',
			text: source
		});
		expect(intent).not.toBeNull();
		expect(cvExperienceOptions(snapshot)).toEqual([]);
		const longText = source + ' ' + 'Additional context. '.repeat(40);
		const longProfile = {
			...profile,
			experience: profile.experience.map((role) =>
				role.id === 'owner' ? { ...role, bullets: [longText] } : role
			)
		};
		for (const template of CURATED_LETTER_TEMPLATES) {
			expect(
				renderExplicitLetterProof(longProfile, { ...reference, text: longText }, template, lang)
			).toBeNull();
		}

		const post = (
			application: typeof app,
			letterProofIntent?: unknown,
			ready = false,
			requestLang?: 'en' | 'pt'
		) =>
			POST({
				request: new Request('http://localhost/api/generate/letter', {
					method: 'POST',
					body: JSON.stringify({
						application,
						profile,
						letterProofIntent,
						lang: requestLang,
						connection: ready
							? { kind: 'api', provider: 'openai', status: 'ready' }
							: { kind: 'manual', provider: 'manual', status: 'manual' }
					})
				})
			} as Parameters<typeof POST>[0]);

		const without = await (await post(app)).json();
		expect(without.plainText).not.toContain(source);

		const saved = parseApplicationRecord({ ...app, letterProofIntent: intent });
		expect(saved?.letterProofIntent).toEqual(intent);
		expect(parseApplicationRecord(app)?.letterProofIntent).toBeUndefined();
		expect(
			parseApplicationRecord({ ...app, letterProofIntent: { version: 999 } })?.letterProofIntent
		).toBeNull();
		expect((await post(saved!, undefined, true)).status).toBe(409);
		expect((await post(saved!, { ...intent, ownerId: 'first' }, true)).status).toBe(409);
		expect((await post(saved!, intent, true)).status).toBe(200);
		expect((await post({ ...app, letterProofIntent: null }, undefined, true)).status).toBe(409);

		for (const template of CURATED_LETTER_TEMPLATES) {
			const response = await post({ ...app, letterTemplateId: template.id }, intent, true);
			expect(response.status, template.id).toBe(200);
			const out = await response.json();
			expect(out).toMatchObject({
				ok: true,
				via: 'deterministic',
				proofSelection: { source: 'user', count: 1 },
				draftApproval: snapshot.receipt
			});
			expect(out.plainText).toContain(source);
			expect(out.plainText).toContain('Developer');
			expect(out.plainText).not.toContain('Analyst');
			expect(out.plainText).not.toContain('500');
			expect(out.plainText).not.toContain('NoSQL');
			const saves = vi.mocked(saveBlob);
			saves.mockClear();
			await downloadLetterPdf({ html: out.html, filename: 'letter.pdf' });
			const bytes = new Uint8Array(await saves.mock.calls[0]![0].arrayBuffer());
			expect((await PDFDocument.load(bytes)).getPageCount(), template.id).toBe(1);
			const { text } = await extractTextFromFile(bytes, 'letter.pdf');
			expect(text.replace(/\s+/g, ' ')).toContain(source);
		}

		expect(resolveProvider).not.toHaveBeenCalled();
		const wrongLanguage = await post(app, intent, true, en ? 'pt' : 'en');
		expect(wrongLanguage.status).toBe(422);
		expect(await wrongLanguage.json()).toMatchObject({
			ok: false,
			code: 'letter_proof_unavailable'
		});
		for (const bad of [
			null,
			{ ...intent, ownerId: 'first' },
			{ ...intent, draftFingerprint: 'old' },
			{ ...intent, source: 'invented' }
		]) {
			const response = await post(app, bad, true);
			expect(response.status).toBe(409);
			expect(await response.json()).toMatchObject({ ok: false, code: 'letter_proof_stale' });
		}
		const changed: typeof app = {
			...app,
			fitReview: {
				...app.fitReview!,
				decisions: app.fitReview!.decisions.map((d) => ({ ...d, note: 'New review.' }))
			}
		};
		changed.fitReview = completeFitReview(getFitReview(changed, profile))!;
		expect((await post(changed, intent, true)).status).toBe(409);
		expect(resolveProvider).not.toHaveBeenCalled();
	}
);
