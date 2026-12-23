import { deriveApplicationJobSpec, jobSourceHash } from '$lib/job/application-job-spec';
import { withReviewedFit } from '$lib/testing/fit-review';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiConnection, CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyBriefing, JobTarget } from '$lib/domain/application';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { bindDatedRoleOrigin } from '$lib/profile/document-origin';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { resolveProvider } from '$lib/ai/registry';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { createOpenAiProvider } from '$lib/ai/openai-compatible';
import { POST } from './+server';

vi.mock('$lib/ai/registry', () => ({
	resolveProvider: vi.fn()
}));

const TEST_API_KEY = 'TEST_KEY_NOT_REAL';
const manualConnection: AiConnection = { kind: 'manual', provider: 'manual', status: 'manual' };

const job: JobTarget = {
	source: 'paste',
	rawText: 'Backend Engineer\nNorthwind Labs — Remote\nRequirements:\n- Java\n',
	companyName: 'Northwind Labs',
	jobTitle: 'Backend Engineer',
	location: 'Remote',
	keywords: ['java']
};

const profile = emptyProfile({
	identity: {
		fullName: 'Jordan Example',
		headline: 'Platform Engineer',
		email: 'jordan@example.com'
	},
	experience: [
		{
			id: 'e1',
			title: 'Platform Engineer',
			company: 'Acme Cloud',
			start: '2022',
			end: 'Present',
			bullets: ['Implemented partner integrations']
		}
	],
	education: [{ id: 'ed1', school: 'State University', degree: 'B.Sc. CS', details: [] }],
	skills: ['TypeScript', 'PostgreSQL']
});

const briefing: CompanyBriefing = {
	summary: 'Northwind Labs builds APIs for operators who care about uptime.',
	themes: ['APIs', 'uptime'],
	via: 'deterministic',
	updatedAt: new Date().toISOString(),
	lang: 'en'
};

function providerThrowing(
	error: unknown,
	sink?: { messages?: CompleteJsonInput['messages'] }
): LlmProvider {
	return {
		id: 'noop',
		async completeJson<T>(req: CompleteJsonInput): Promise<T> {
			if (sink) sink.messages = req.messages;
			throw error;
		}
	};
}

function promptHashFromMessages(messages: CompleteJsonInput['messages'] | undefined): string {
	const system = messages?.find((m) => m.role === 'system')?.content ?? '';
	const user = messages?.find((m) => m.role === 'user')?.content ?? '';
	return hashPrompt(system, user);
}

function applicationWith() {
	const application = createApplication({
		job,
		outputs: ['cv'],
		templateId: 'harvard-college',
		lang: 'en',
		profileId: profile.id
	});
	application.companyBriefing = briefing;
	return withReviewedFit(application, profile);
}

function readyConnection(): AiConnection {
	return {
		kind: 'api',
		provider: 'openai',
		model: 'gpt-4.1-mini',
		apiKey: TEST_API_KEY,
		status: 'ready'
	};
}

async function postCv(body: unknown) {
	const request = new Request('http://localhost/api/generate/cv', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body)
	});
	const response = await POST({ request } as never);
	return { status: response.status, json: await response.json() };
}

describe('POST /api/generate/cv', () => {
	beforeEach(() => {
		vi.mocked(resolveProvider).mockReset();
	});

	it('returns only the approval receipt on a successful Manual request', async () => {
		const application = applicationWith();
		const { status, json } = await postCv({ application, profile, connection: manualConnection });
		expect(status).toBe(200);
		expect(json.draftApproval).toEqual({
			version: 1,
			applicationId: application.id,
			fingerprint: expect.stringMatching(/^draft-approval-v1:[a-f0-9]{64}$/)
		});
		expect(json).not.toHaveProperty('approvalSnapshot');
	});

	it.each([true, false])(
		'renders the original role blocks in a single provider request (valid picks: %s)',
		async (valid) => {
			const first = 'Maintained TypeScript build checks.';
			const second = 'Wrote TypeScript integration tests.';
			const reference = 'Documented release procedures.';
			const candidate = emptyProfile({
				id: 'role-plan-fixture',
				identity: { fullName: 'Jordan Example' },
				experience: [
					{
						id: 'api',
						title: 'Engineer',
						company: 'Example Studio',
						start: '2022',
						end: '2024',
						bullets: [reference, first, second]
					},
					{
						id: 'research',
						title: 'Analyst',
						company: 'Example Labs',
						start: '2018',
						end: '2020',
						bullets: ['Analyzed survey results.']
					}
				],
				education: [{ id: 'ed1', school: 'State University', degree: 'B.Sc. CS', details: [] }]
			});
			const importedRole = candidate.experience[0]!;
			const documentRevision = 'a'.repeat(64);
			importedRole.documentOrigin = await bindDatedRoleOrigin(
				importedRole,
				{
					company: importedRole.company!,
					title: importedRole.title!,
					start: importedRole.start!,
					end: importedRole.end!,
					bullets: importedRole.bullets,
					source: { companyAndDates: 'p1:l2', title: 'p1:l3', bullets: ['p1:l4', 'p1:l5', 'p1:l6'] }
				},
				'pdf',
				documentRevision
			);
			expect(importedRole.documentOrigin).toBeDefined();
			const posting = {
				source: 'paste' as const,
				rawText: 'Backend Engineer\nRequired: TypeScript',
				keywords: []
			};
			const application = withReviewedFit(
				createApplication({
					job: posting,
					outputs: ['cv'],
					templateId: 'harvard-college',
					jobSpec: {
						...deriveApplicationJobSpec(posting),
						mustHave: ['TypeScript'],
						keywords: [],
						edited: true
					}
				}),
				candidate
			);
			const approval = await buildDraftApproval(application, candidate);
			if (!approval.ok) throw new Error(approval.code);
			expect(approval.snapshot.decisions[0]?.posting).toMatchObject({
				quote: 'TypeScript',
				priority: 'required',
				source: { kind: 'posting', id: application.id }
			});
			expect(
				approval.snapshot.candidate.find(({ text }) => text === second)?.document
			).toMatchObject({ documentRevision, line: 'p1:l6' });
			const withoutOrigin = structuredClone(candidate);
			delete withoutOrigin.experience[0]!.documentOrigin;
			const withoutApproval = await buildDraftApproval(application, withoutOrigin);
			if (!withoutApproval.ok) throw new Error(withoutApproval.code);
			expect(approval.snapshot.receipt.fingerprint).not.toBe(
				withoutApproval.snapshot.receipt.fingerprint
			);
			expect(approval.snapshot.decisions).toEqual(withoutApproval.snapshot.decisions);
			const completeJson = vi.fn(async (input: CompleteJsonInput) => {
				const payload = JSON.parse(input.messages[1].content);
				expect(JSON.stringify(input.messages)).not.toMatch(
					/dated-role-layout-v1|p1:l|a{64}|posting-revision-v1|requirement-v1:/g
				);
				expect(payload.experienceChoices.map((choice: { text: string }) => choice.text)).toEqual([
					first,
					second
				]);
				expect(
					payload.draftSections.some((section: { id: string }) => section.id === 'experience')
				).toBe(false);
				return {
					headerLines: ['Jordan Example'],
					sections: [
						{
							id: 'experience',
							content: 'Invented Programmer at Fiction Labs. Cut latency by 80%.'
						}
					],
					experienceOrder: valid ? [2, 1] : [99, 2]
				};
			});
			vi.mocked(resolveProvider).mockReturnValue({
				id: 'fixture',
				async completeJson<T>(input: CompleteJsonInput): Promise<T> {
					return (await completeJson(input)) as T;
				}
			});
			const { status, json } = await postCv({
				profile: candidate,
				application,
				connection: readyConnection()
			});
			expect(completeJson).toHaveBeenCalledTimes(1);
			if (!valid) {
				expect(status).toBe(422);
				expect(json).toMatchObject({ ok: false, code: 'ai_draft_not_generated' });
				expect(json).not.toHaveProperty('html');
				return;
			}
			expect(status).toBe(200);
			expect(json.draftApproval).toEqual(approval.snapshot.receipt);
			expect(JSON.stringify(json)).not.toMatch(
				/dated-role-layout-v1|p1:l|a{64}|posting-revision-v1|requirement-v1:/g
			);
			expect(json.html).toContain('class="doc-role"');
			for (const expected of [
				first,
				second,
				reference,
				'Example Studio',
				'Example Labs',
				'2022',
				'State University'
			]) {
				expect(json.html).toContain(expected);
			}
			expect(JSON.stringify(json)).not.toMatch(/Fiction Labs|80%|evidence-v1:/);
			expect(json.html.indexOf(first) < json.html.indexOf(second)).toBe(!valid);
			const experience = json.sections.find(
				(section: { id: string }) => section.id === 'experience'
			);
			expect(experience.content.indexOf(first) < experience.content.indexOf(second)).toBe(!valid);
			const manual = await postCv({
				profile: candidate,
				application,
				connection: manualConnection
			});
			expect(manual.json.via).toBe('deterministic');
			expect(manual.json.html.indexOf(first)).toBeLessThan(manual.json.html.indexOf(second));
		}
	);

	it('blocks both manual and assisted requests without a current human review', async () => {
		const application = { ...applicationWith(), fitReview: undefined };
		for (const connection of [null, readyConnection()]) {
			const { status, json } = await postCv({ application, profile, connection });
			expect(status).toBe(409);
			expect(json.code).toBe('fit_review_required');
		}
		expect(resolveProvider).not.toHaveBeenCalled();
	});

	it('returns errorCode timeout and a trace whose promptHash matches buildPrompt', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'timeout' }), sink)
		);
		const { status, json } = await postCv({
			application: applicationWith(),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(422);
		expect(json).not.toHaveProperty('html');
		expect(json).toMatchObject({
			ok: false,
			code: 'ai_draft_not_generated',
			fallbackReason: 'error',
			errorCode: 'timeout'
		});
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it('returns errorCode unauthorized with a secret-free trace', async () => {
		const sink: { messages?: CompleteJsonInput['messages'] } = {};
		vi.mocked(resolveProvider).mockReturnValue(
			providerThrowing(Object.assign(new Error('x'), { code: 'unauthorized' }), sink)
		);
		const { status, json } = await postCv({
			application: applicationWith(),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(422);
		expect(json.errorCode).toBe('unauthorized');
		expect(json).not.toHaveProperty('html');
		expect(json.trace.latencyMs).toBeGreaterThanOrEqual(0);
		expect(json.trace.promptHash).toBe(promptHashFromMessages(sink.messages));
		expect(JSON.stringify(json.trace)).not.toContain(TEST_API_KEY);
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	it.each([
		undefined,
		null,
		{ ...readyConnection(), status: 'needs_setup' },
		{ ...readyConnection(), provider: 'noop' },
		readyConnection()
	])(
		'rejects unavailable connection without a deterministic replacement (%j)',
		async (connection) => {
			const { status, json } = await postCv({
				application: applicationWith(),
				profile,
				connection
			});
			expect(status).toBe(409);
			expect(json).toMatchObject({ ok: false, code: 'ai_provider_required' });
			expect(json).not.toHaveProperty('html');
		}
	);

	it('returns 422 output_disabled for a fit-only application (empty outputs)', async () => {
		const application = createApplication({
			job,
			outputs: [],
			fit: true,
			templateId: 'harvard-college',
			lang: 'en',
			profileId: profile.id
		});
		application.companyBriefing = briefing;
		const { status, json } = await postCv({ application, profile });
		expect(status).toBe(422);
		expect(json).toMatchObject({ ok: false, code: 'output_disabled' });
	});

	it('marks a JobSpec mustHave absent from candidate history as unsupported', async () => {
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'noop',
			async completeJson<T>() {
				return {
					headerLines: ['Jordan Example', 'Platform Engineer'],
					sections: [
						{ id: 'education', title: 'Education', content: 'B.Sc. CS · State University' },
						{
							id: 'experience',
							title: 'Experience',
							content: [
								'Platform Engineer · Acme Cloud',
								'2022 – Present',
								'- Implemented partner integrations'
							].join('\n')
						},
						{ id: 'skills', title: 'Skills', content: 'TypeScript\nPostgreSQL\nKubernetes' }
					]
				} as T;
			}
		});
		const application = applicationWith();
		application.jobSpec = {
			keywords: ['kubernetes'],
			mustHave: ['Kubernetes'],
			excerpt: 'Requirements:\n- Kubernetes',
			edited: true,
			sourceHash: jobSourceHash(job.rawText)
		};
		const { status, json } = await postCv({
			application: withReviewedFit(application, profile),
			profile,
			connection: readyConnection()
		});
		expect(status).toBe(200);
		expect(json.via).toBe('llm');
		const kube = (json.sections as { claims: { text: string; supported: boolean }[] }[])
			.flatMap((section) => section.claims)
			.filter((claim) => /kubernetes/i.test(claim.text));
		expect(kube.length).toBeGreaterThan(0);
		expect(kube.every((claim) => claim.supported === false)).toBe(true);
		expect(
			(json.status.warnings as { kind: string; message: string }[]).some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
		expect(String(json.html)).not.toMatch(/Kubernetes/i);
		const coverage = json.status.coverage as { requirement: string; status: string }[];
		expect(coverage.find((row) => /kubernetes/i.test(row.requirement))?.status).toBe('gap');
	});

	it('returns errorCode invalid_json when the body is not JSON', async () => {
		const { status, json } = await postCv('not-json{');
		expect(status).toBe(400);
		expect(json).toMatchObject({
			ok: false,
			code: 'invalid_json',
			errorCode: 'invalid_json'
		});
		expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
	});

	describe('request abort', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
		});

		it('propagates request AbortSignal to provider fetch and returns aborted', async () => {
			const controller = new AbortController();
			const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
				controller.abort();
				expect(init?.signal).toBeDefined();
				expect(init?.signal?.aborted).toBe(true);
				return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
			});
			vi.stubGlobal('fetch', fetchMock);
			vi.mocked(resolveProvider).mockReturnValue(
				createOpenAiProvider({ apiKey: TEST_API_KEY, model: 'gpt-4.1-mini' })
			);

			const request = new Request('http://localhost/api/generate/cv', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					application: applicationWith(),
					profile,
					connection: readyConnection()
				}),
				signal: controller.signal
			});
			const response = await POST({ request } as never);
			const json = await response.json();

			expect(fetchMock).toHaveBeenCalled();
			const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
			expect(init?.signal?.aborted).toBe(true);
			expect(json).toMatchObject({
				ok: false,
				code: 'ai_draft_not_generated',
				fallbackReason: 'error',
				errorCode: 'aborted'
			});
			expect(JSON.stringify(json)).not.toContain(TEST_API_KEY);
		});
	});
});
