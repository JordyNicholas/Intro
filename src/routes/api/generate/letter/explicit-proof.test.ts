import { expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createApplication, parseApplicationRecord } from '$lib/domain/application';
import { renderExplicitLetterProof } from '$lib/letter/build';
import { CURATED_LETTER_TEMPLATES } from '$lib/domain/letter-template';
import { emptyProfile } from '$lib/domain/profile';
import { bindDatedRoleOrigin } from '$lib/profile/document-origin';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { recordLetterProofIntent } from '$lib/fit/letter-proof-intent';
import { cvExperienceOptions } from '$lib/cv/experience-plan';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { resolveProvider } from '$lib/ai/registry';
import type { CompleteJsonInput } from '$lib/domain/ai-connection';
import { downloadLetterDocx, downloadLetterPdf } from '$lib/letter/export';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn()
}));
vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

it.each(['en', 'pt'] as const)(
	'renders one separately approved partial accomplishment (%s)',
	async (lang) => {
		vi.mocked(resolveProvider).mockReset();
		const en = lang === 'en';
		const source = en
			? 'Led a PostgreSQL database upgrade with Amazon Aurora, reducing reporting latency by 35%.'
			: 'Liderou a atualização do banco PostgreSQL no Amazon Aurora, reduzindo a latência de relatórios em 35%.';
		const other = en
			? 'Built a PostgreSQL integration to process 500 records.'
			: 'Criou uma integração PostgreSQL para processar 500 registros.';
		const pitch = en ? 'I build reliable applications.' : 'Eu desenvolvo aplicações confiáveis.';
		const employerFact = en
			? 'Target Studio builds tools for agricultural teams.'
			: 'Target Studio desenvolve ferramentas para equipes agrícolas.';
		const profile = emptyProfile({
			identity: { fullName: 'Alex Example' },
			summary: pitch,
			education: [
				{
					id: 'edu',
					degree: en ? 'Computer Science' : 'Ciência da Computação',
					school: 'Example University',
					details: []
				}
			],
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
		const imported = profile.experience[1]!;
		imported.documentOrigin = await bindDatedRoleOrigin(
			imported,
			{
				company: imported.company!,
				title: imported.title!,
				start: imported.start!,
				end: imported.end!,
				bullets: imported.bullets,
				source: { companyAndDates: 'd:l6', title: 'd:l7', bullets: ['d:l8'] }
			},
			'docx',
			'b'.repeat(64)
		);
		expect(imported.documentOrigin).toBeDefined();
		const term = en ? 'SQL and NoSQL databases' : 'Bancos SQL e NoSQL';
		const job = {
			source: 'paste' as const,
			jobTitle: en ? 'Platform Engineer' : 'Engenharia de Plataforma',
			companyName: 'Target Studio',
			rawText: (en ? 'Required:\r\n- ' : 'Requisitos:\r\n- ') + term,
			keywords: []
		};
		const app = createApplication({
			job,
			outputs: ['cv', 'letter'],
			fit: true,
			lang,
			jobSpec: { ...deriveApplicationJobSpec(job), mustHave: [term], keywords: [], edited: true }
		});
		app.companyFacts = [
			{ id: 'approved', claim: employerFact, status: 'approved', sourceType: 'company_site' }
		];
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
		expect(snapshot.decisions[0]?.posting).toMatchObject({
			quote: term,
			priority: 'required',
			source: { kind: 'posting', id: app.id }
		});
		const reference = snapshot.candidate.find(({ text }) => text === source)!;
		expect(reference.document).toMatchObject({
			kind: 'docx',
			line: 'd:l8',
			documentRevision: 'b'.repeat(64)
		});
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

		const calls = vi.fn(async (input: CompleteJsonInput) => {
			const context = JSON.parse(input.messages[1].content);
			expect(JSON.stringify(input.messages)).not.toMatch(
				/dated-role-layout-v1|d:l|b{64}|posting-revision-v1|requirement-v1:/g
			);
			expect(input.messages.map(({ content }) => content).join(' ')).not.toContain(source);
			expect(input.messages.map(({ content }) => content).join(' ')).not.toContain(other);
			expect(context.openingOptions.length + context.closingOptions.length).toBeGreaterThan(2);
			return { paragraphs: [context.openingOptions.at(-1), context.closingOptions.at(-1)] };
		});
		const readyProvider = {
			id: 'fixture',
			async completeJson<T>(input: CompleteJsonInput) {
				return (await calls(input)) as T;
			}
		};
		vi.mocked(resolveProvider).mockReturnValue(readyProvider);
		const without = await (await post(app)).json();
		expect(without.plainText).not.toContain(source);
		expect(resolveProvider).not.toHaveBeenCalled();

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
			const appWithTemplate = { ...app, letterTemplateId: template.id };
			const beforeCalls = calls.mock.calls.length;
			const manualResponse = await post(appWithTemplate, intent);
			expect(manualResponse.status, template.id).toBe(200);
			const manual = await manualResponse.json();
			expect(manual).toMatchObject({
				via: 'deterministic',
				proofSelection: { source: 'user', count: 1 }
			});
			expect(calls.mock.calls.length).toBe(beforeCalls);

			const response = await post(appWithTemplate, intent, true);
			expect(response.status, template.id).toBe(200);
			expect(calls.mock.calls.length).toBe(beforeCalls + 1);
			const out = await response.json();
			expect(out).toMatchObject({
				ok: true,
				via: 'llm',
				trace: { step: 'tailor_letter', promptVersion: 'protected-1', via: 'llm' },
				proofSelection: { source: 'user', count: 1 },
				draftApproval: snapshot.receipt
			});
			expect(JSON.stringify(out)).not.toMatch(
				/dated-role-layout-v1|d:l|b{64}|posting-revision-v1|requirement-v1:/g
			);
			expect(out.plainText).not.toBe(manual.plainText);
			expect(out.plainText.split(source)).toHaveLength(2);
			expect(out.plainText).toContain('Developer');
			expect(out.plainText).not.toContain('Analyst');
			expect(out.plainText).not.toContain('500');
			expect(out.plainText).not.toContain('NoSQL');
			expect(out.plainText).toContain(employerFact);
			if (template.id === 'stanford-career') expect(out.plainText).toContain(pitch);
			if (template.id === 'oxford-traditional')
				expect(out.plainText).toContain('Example University');
			const proof = out.sections.find((section: { content: string }) =>
				section.content.includes(source)
			);
			const originalProof = manual.sections.find((section: { content: string }) =>
				section.content.includes(source)
			);
			expect(proof).toEqual(originalProof);
			expect(proof.paragraphOrigin).toBe('deterministic');
			expect(
				out.sections.some(
					(section: { paragraphOrigin: string }) => section.paragraphOrigin === 'provider'
				)
			).toBe(true);
			for (const section of out.sections.slice(1, -1))
				expect(section).toEqual(
					manual.sections.find((prior: { id: string }) => prior.id === section.id)
				);
			const saves = vi.mocked(saveBlob);
			saves.mockClear();
			await downloadLetterPdf({ html: out.html, filename: 'letter.pdf' });
			await downloadLetterDocx({ html: out.html, filename: 'letter.docx' });
			for (const [blob, filename] of saves.mock.calls) {
				const bytes = new Uint8Array(await blob.arrayBuffer());
				if (filename.endsWith('.pdf'))
					expect((await PDFDocument.load(bytes)).getPageCount(), template.id).toBe(1);
				const { text } = await extractTextFromFile(bytes, filename);
				expect(text.replace(/\s+/g, ' ')).toContain(source);
			}
		}

		for (const reply of [
			{ proofOrder: [1] },
			{ paragraphs: [source] },
			{ paragraphs: [source, source] },
			{ paragraphs: ['I delivered a 500% performance gain.', source] },
			{ paragraphs: ['untrusted text', 'untrusted closing', 'extra paragraph'] }
		]) {
			vi.mocked(resolveProvider).mockReturnValue({
				id: 'bad-fixture',
				async completeJson<T>() {
					return reply as T;
				}
			});
			const response = await post(saved!, intent, true);
			expect(response.status).toBe(422);
			const rejected = await response.json();
			expect(rejected).toMatchObject({ ok: false, code: 'ai_draft_not_generated' });
			expect(rejected).not.toHaveProperty('html');
		}
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'unchanged',
			async completeJson<T>(input: CompleteJsonInput) {
				const context = JSON.parse(input.messages[1].content);
				return { paragraphs: [context.openingOptions[0], context.closingOptions[0]] } as T;
			}
		});
		expect((await post(saved!, intent, true)).status).toBe(422);
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'timeout',
			async completeJson<T>(): Promise<T> {
				throw Object.assign(new Error('fixture'), { code: 'timeout' });
			}
		});
		const timedOut = await post(saved!, intent, true);
		expect(timedOut.status).toBe(422);
		const failure = await timedOut.json();
		expect(failure).toMatchObject({
			ok: false,
			code: 'ai_draft_not_generated',
			errorCode: 'timeout'
		});
		expect(failure).not.toHaveProperty('html');
		vi.mocked(resolveProvider).mockReturnValue(null);
		expect((await post(saved!, intent, true)).status).toBe(409);

		vi.mocked(resolveProvider).mockClear();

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
