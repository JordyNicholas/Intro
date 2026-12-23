import { expect, it, vi } from 'vitest';
import { createApplication } from '$lib/domain/application';
import type { CompleteJsonInput } from '$lib/domain/ai-connection';
import { emptyProfile } from '$lib/domain/profile';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { buildLetterDeterministic } from '$lib/letter/build';
import { resolveProvider } from '$lib/ai/registry';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({ resolveProvider: vi.fn() }));

it.each(['en', 'pt'] as const)(
	'checks candidate metrics against reviewed Fit and labels paragraph origins (%s)',
	async (lang) => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Offline only'));
		try {
			const en = lang === 'en';
			const first = en
				? 'Reduced TypeScript deployment wait time by 12%.'
				: 'Reduzi o tempo de implantação do TypeScript em 12%.';
			const second = en
				? 'Reduced TypeScript billing latency by 35%.'
				: 'Reduzi a latência de cobrança do TypeScript em 35%.';
			const outside = en
				? 'Improved Ruby queue latency by 27%.'
				: 'Melhorei a latência da fila Ruby em 27%.';
			const profile = emptyProfile({
				identity: { fullName: 'Synthetic Applicant' },
				experience: [
					{
						id: 'role',
						company: 'Example Studio',
						title: 'Developer',
						start: '2022',
						end: '2024',
						bullets: [first, outside]
					},
					{
						id: 'second-role',
						company: 'Example Studio',
						title: 'Analyst',
						start: '2020',
						end: '2022',
						bullets: [second]
					}
				]
			});
			const job = {
				source: 'paste' as const,
				jobTitle: en ? 'Platform Engineer' : 'Engenharia de Plataforma',
				companyName: 'Northwind Labs',
				rawText: 'TypeScript',
				keywords: []
			};
			const jobSpec = {
				...deriveApplicationJobSpec(job),
				mustHave: ['TypeScript'],
				keywords: [],
				edited: true
			};
			const app = createApplication({
				job,
				outputs: ['letter'],
				fit: true,
				lang,
				jobSpec,
				letterTemplateId: 'harvard-mcs'
			});
			app.fitReview = {
				decisions: getFitReview(app, profile).rows.map(({ fingerprint }) => ({
					fingerprint,
					disposition: 'supported'
				}))
			};
			app.fitReview = completeFitReview(getFitReview(app, profile)) ?? undefined;
			const approval = await buildDraftApproval(app, profile);
			if (!approval.ok) throw new Error(approval.code);
			expect(approval.snapshot.candidate.some(({ text }) => text === first)).toBe(true);
			expect(approval.snapshot.candidate.some(({ text }) => text === outside)).toBe(false);
			const input = {
				profile,
				job,
				jobSpec,
				lang,
				approvedFacts: [],
				reviewedProof: approval.snapshot,
				templateId: 'harvard-mcs',
				companyBriefing: {
					summary: '',
					themes: [],
					via: 'deterministic' as const,
					updatedAt: '2026-12-21T12:00:00Z',
					lang
				}
			};
			const draft = buildLetterDeterministic(input);
			expect(draft.paragraphs).toHaveLength(3);
			const opener = en
				? 'I am applying for the Platform Engineer role at Northwind Labs and welcome the chance to contribute.'
				: draft.paragraphs[0];
			let offered: Array<{ number: number; text: string; company: string; title: string }> = [];
			const offer = async (proof?: string, choice?: number[] | 'second') => {
				vi.mocked(resolveProvider).mockReturnValue({
					id: 'scripted',
					async completeJson<T>(request: CompleteJsonInput) {
						const context = JSON.parse(
							request.messages.find(({ role }) => role === 'user')!.content
						);
						offered = context.proofMenu?.choices ?? [];
						if (choice !== undefined) {
							const order =
								choice === 'second'
									? [offered.find(({ text }) => text === second)!.number]
									: choice;
							const paragraphs = proof ? [opener, proof, draft.paragraphs[2]] : undefined;
							return { proofOrder: order, ...(paragraphs ? { paragraphs } : {}) } as T;
						}
						return { paragraphs: [opener, proof, draft.paragraphs[2]] } as T;
					}
				});
				const connection =
					proof || choice !== undefined
						? {
								kind: 'api',
								provider: 'openai',
								model: 'fixture',
								apiKey: 'fixture',
								status: 'ready'
							}
						: { kind: 'manual', provider: 'manual', status: 'manual' };
				const request = new Request('http://localhost/api/generate/letter', {
					method: 'POST',
					body: JSON.stringify({
						application: { ...app, companyBriefing: input.companyBriefing },
						profile,
						connection
					})
				});
				const response = await POST({ request } as Parameters<typeof POST>[0]);
				const output = await response.json();
				if (Array.isArray(choice)) {
					expect(response.status).toBe(422);
					return output;
				}
				expect(response.status).toBe(200);
				expect(output.draftApproval).toEqual(approval.snapshot.receipt);
				expect(output).not.toHaveProperty('approvalSnapshot');
				return output;
			};
			const validProof = en ? 'I reduced TypeScript deployment wait time by 12%.' : first;
			const valid = await offer(validProof);
			expect(valid.via).toBe('llm');
			expect(valid.sections[1]).toMatchObject({
				content: validProof,
				paragraphOrigin: 'provider'
			});
			expect(valid.plainText).not.toContain('35%');

			expect(approval.snapshot.candidate.some(({ text }) => text === second)).toBe(true);
			const secondProof = en ? 'I reduced TypeScript billing latency by 35%.' : second;
			const both = await offer(`${validProof} ${secondProof}`);
			expect(both.sections[1]).toMatchObject({
				content: `${validProof} ${secondProof}`,
				paragraphOrigin: 'provider'
			});

			const wrongMetric = validProof.replace('12%', '35%');
			const swapped = await offer(wrongMetric);
			expect(swapped.plainText).not.toContain(wrongMetric);
			expect(swapped.sections[1]).toMatchObject({
				content: draft.paragraphs[1],
				paragraphOrigin: 'deterministic'
			});
			const causal = en
				? 'I reduced TypeScript deployment wait time by 12%, which reduced TypeScript billing latency by 35%.'
				: 'Reduzi o tempo de implantação do TypeScript em 12%, o que reduziu a latência de cobrança do TypeScript em 35%.';
			const linked = await offer(causal);
			expect(linked.plainText).not.toContain(causal);
			expect(linked.sections[1]).toMatchObject({ paragraphOrigin: 'deterministic' });

			const outsideProof = en ? 'I improved Ruby queue latency by 27%.' : outside;
			const attempted = await offer(outsideProof);
			expect(attempted.plainText).not.toContain('27%');
			expect(attempted.via).toBe('llm');
			expect(attempted.sections[0]).toMatchObject({ paragraphOrigin: 'provider' });
			expect(attempted.sections[1]).toMatchObject({
				content: draft.paragraphs[1],
				paragraphOrigin: 'deterministic'
			});
			expect(
				(await offer()).sections.every(
					(section: { paragraphOrigin: string }) => section.paragraphOrigin === 'deterministic'
				)
			).toBe(true);
			const selection = await offer(undefined, 'second');
			expect(offered.map(({ text }) => text)).toEqual([first, second]);
			expect(offered.every(({ company }) => company === 'Example Studio')).toBe(true);
			expect(selection).toMatchObject({
				via: 'llm',
				proofSelection: { source: 'provider', count: 1 }
			});
			expect(selection.plainText).toContain(second);
			expect(selection.plainText.indexOf('Analyst')).toBeLessThan(
				selection.plainText.indexOf(second)
			);
			expect(selection.plainText).toContain('Analyst');
			expect(selection.plainText).not.toContain('Developer');
			expect(selection.plainText).not.toContain(first);
			expect(
				selection.sections.every(
					(section: { paragraphOrigin: string }) => section.paragraphOrigin === 'deterministic'
				)
			).toBe(true);

			// Prose in a selector reply may contain unsupported claims; do not apply it.
			const mixedReply = await offer(outsideProof, 'second');
			expect(mixedReply.plainText).toBe(selection.plainText);
			for (const invalid of [[99], [1, 1], []]) {
				const rejected = await offer(outsideProof, invalid);
				expect(rejected).toMatchObject({
					ok: false,
					code: 'ai_draft_not_generated',
					fallbackReason: 'ungrounded'
				});
				expect(rejected).not.toHaveProperty('plainText');
			}

			expect(fetchSpy).not.toHaveBeenCalled();
		} finally {
			fetchSpy.mockRestore();
		}
	}
);
