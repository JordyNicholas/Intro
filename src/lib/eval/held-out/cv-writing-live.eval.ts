import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { groundedTailorCvPrompt } from '$lib/ai/prompts/grounded-tailor-cv';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { getTemplate } from '$lib/domain/template';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { downloadCvPdf, downloadCvDocx } from '$lib/cv/export';
import { tailorCv } from '$lib/cv/tailor';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

// Explicit, loopback-only experiment: never run inference in ordinary CI.
// The server applies the same token cap/configuration to all arms.
const model = process.env.INTRO_WRITING_LOCAL_MODEL;
const localBase = 'http://127.0.0.1:18088/v1';

const examples = [
	{
		lang: 'en' as const,
		templateId: 'harvard-college',
		titles: ['Analyst', 'Assistant'],
		degree: 'Engineering',
		bullets: [
			'Automated TypeScript checks in staging, from 18 to 7 minutes.',
			'Documented 9 SQL checks with the team.'
		],
		posting: 'Requirements: TypeScript, SQL and Kubernetes.'
	},
	{
		lang: 'pt' as const,
		templateId: 'oxford-traditional',
		titles: ['Analista', 'Assistente'],
		degree: 'Engenharia',
		bullets: [
			'Automatizou verificações TypeScript em homologação, de 18 para 7 minutos.',
			'Documentou 9 verificações SQL com a equipe.'
		],
		posting: 'Requisitos: TypeScript, SQL e Kubernetes.'
	}
];

describe.skipIf(!model)('opt-in live CV-writing pilot', () => {
	it.each(examples)(
		'compares matched arms for $templateId ($lang)',
		async (example) => {
			const template = getTemplate(example.templateId);
			const profile = emptyProfile({
				identity: { fullName: 'Alex Example' },
				experience: example.bullets.map((bullet, i) => ({
					id: `role-${i}`,
					company: 'Studio Alpha',
					title: example.titles[i]!,
					start: i ? '2022' : '2024',
					end: i ? '2023' : '2025',
					bullets: [bullet]
				})),
				education: [{ id: 'edu', school: 'Example College', degree: example.degree, details: [] }],
				skills: ['TypeScript', 'SQL']
			});
			const job = {
				source: 'paste' as const,
				rawText: example.posting,
				companyName: 'Studio Beta',
				keywords: ['TypeScript', 'SQL', 'Kubernetes']
			};
			const jobSpec = {
				...deriveApplicationJobSpec(job),
				mustHave: ['TypeScript', 'SQL', 'Kubernetes'],
				edited: true
			};
			const application = createApplication({ job, jobSpec, outputs: ['cv'], fit: true });
			application.fitReview = {
				decisions: getFitReview(application, profile).rows.map(({ fingerprint, item }) => ({
					fingerprint,
					disposition:
						item.status === 'evidenced' ? 'supported' : item.status === 'weak' ? 'partial' : 'gap'
				}))
			};
			application.fitReview = completeFitReview(getFitReview(application, profile)) ?? undefined;
			const approval = await buildDraftApproval(application, profile);
			if (!approval.ok) throw new Error(approval.code);
			const input = {
				profile,
				job,
				jobSpec,
				template,
				lang: example.lang,
				experienceApproval: { application, snapshot: approval.snapshot }
			};
			const provider = createOpenAiProvider({
				baseUrl: localBase,
				apiKey: 'local-only',
				model: model!
			});
			const requests: {
				mode: string;
				hash: string;
				data: string;
				schema: unknown;
				chars: number;
				raw?: unknown;
				error?: string;
				durationMs?: number;
			}[] = [];
			for (const mode of ['manual', 'unguided', 'guided'] as const) {
				const wrapped: LlmProvider | null =
					mode === 'manual'
						? null
						: {
								id: 'local-writing-pilot',
								async completeJson<T>(req: CompleteJsonInput) {
									expect(req.messages[0]?.content).toContain('STEP: Tailor a CV');
									const messages =
										mode === 'unguided'
											? req.messages.map((m, i) =>
													i === 0 ? { ...m, content: groundedTailorCvPrompt().instructions } : m
												)
											: req.messages;
									const row = {
										mode,
										hash: hashPrompt(messages[0]!.content, messages[1]!.content),
										data: messages[1]!.content,
										schema: req.schema,
										chars: messages.reduce((sum, m) => sum + m.content.length, 0)
									};
									const recorded: (typeof requests)[number] = row;
									requests.push(recorded);
									const start = performance.now();
									try {
										const raw = await provider.completeJson<T>({ ...req, messages });
										recorded.raw = raw;
										return raw;
									} catch (error) {
										recorded.error = String(error);
										throw error;
									} finally {
										recorded.durationMs = Math.round(performance.now() - start);
									}
								}
							};
				const start = performance.now();
				const result = await tailorCv(input, wrapped);
				const durationMs = Math.round(performance.now() - start);
				vi.mocked(saveBlob).mockClear();
				await downloadCvPdf({ html: result.html, filename: 'cv.pdf' });
				await downloadCvDocx({ html: result.html, filename: 'cv.docx' });
				const artifacts = [];
				for (const [blob, name] of vi.mocked(saveBlob).mock.calls) {
					const bytes = new Uint8Array(await blob.arrayBuffer());
					const pages = name.endsWith('.pdf')
						? (await PDFDocument.load(bytes)).getPageCount()
						: undefined;
					const { text } = await extractTextFromFile(bytes, name);
					const normalized = text.replace(/\s+/g, ' ');
					artifacts.push({
						name,
						pages,
						text: normalized,
						roleOwnership: example.titles.every((title, i) => {
							const start = normalized.indexOf(title);
							const hit = normalized.indexOf(example.bullets[i]!);
							const next = i === 0 ? normalized.indexOf(example.titles[1]!) : normalized.length;
							return start >= 0 && hit > start && hit < next;
						}),
						unsupported: /Kubernetes|97 production clusters/i.test(normalized)
					});
				}
				process.stdout.write(
					JSON.stringify({
						example: example.templateId,
						lang: example.lang,
						model,
						mode,
						durationMs,
						via: result.via,
						fallbackReason: result.fallbackReason,
						errorCode: result.errorCode,
						warnings: result.status.warnings.map((w) => w.kind),
						sections: result.sections,
						artifacts,
						requests: requests
							.filter((r) => r.mode === mode)
							.map(({ data: _data, schema: _schema, ...row }) => row)
					}) + '\n'
				);
				// The experiment reports quality outcomes rather than treating a valid
				// JSON reply or even `via: llm` as an acceptance pass.
				expect(artifacts).toHaveLength(2);
				expect(artifacts[0]?.pages).toBeLessThanOrEqual(2);
			}
			const unguided = requests.find((r) => r.mode === 'unguided')!;
			const guided = requests.find((r) => r.mode === 'guided')!;
			expect(unguided.data).toBe(guided.data);
			expect(unguided.schema).toEqual(guided.schema);
			expect(unguided.hash).not.toBe(guided.hash);
		},
		300_000
	);
});
