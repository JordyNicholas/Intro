import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { groundedTailorCvPrompt } from '$lib/ai/prompts/grounded-tailor-cv';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import { downloadCvPdf, downloadCvDocx } from '$lib/cv/export';
import { tailorCv } from '$lib/cv/tailor';
import { saveBlob } from '$lib/export/save-blob';
import { extractTextFromFile } from '$lib/profile/parse-document';
import { writingExamples, writingInput } from './cv-writing-summary-fixtures';

vi.mock('$lib/export/save-blob', () => ({ saveBlob: vi.fn() }));

// Explicit, loopback-only experiment: never run inference in ordinary CI.
// The server applies the same token cap/configuration to all arms.
const model = process.env.INTRO_WRITING_LOCAL_MODEL;
const localBase = 'http://127.0.0.1:18088/v1';

describe.skipIf(!model)('opt-in live CV-writing summary pilot', () => {
	it.each(writingExamples)(
		'compares matched arms for $templateId ($lang)',
		async (example) => {
			const input = await writingInput(example);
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
						sectionIds: result.sections.map(({ id }) => id),
						educationCorrect:
							result.sections
								.find(({ id }) => id === 'education')
								?.content.includes(example.degree) ?? false,
						skillsCorrect:
							result.sections
								.find(({ id }) => id === 'skills')
								?.content.split('\n')
								.every((line) => ['TypeScript', 'SQL'].includes(line)) ?? false,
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
