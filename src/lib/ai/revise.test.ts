import { describe, expect, it } from 'vitest';
import type { CompleteJsonInput, LlmProvider } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import type { GenerationErrorCode } from './generation-trace';
import { reviseInPlace } from './revise';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Acme Cloud hiring Platform Engineer',
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	keywords: ['platform', 'TypeScript']
};

const facts: CompanyFact[] = [
	{
		id: 'f1',
		claim: 'Acme Cloud builds data platforms.',
		sourceType: 'job_post',
		status: 'approved'
	}
];

const profile = emptyProfile({
	identity: { fullName: 'Jane Doe', headline: 'Platform Engineer' },
	experience: [
		{
			id: 'e1',
			company: 'Acme Cloud',
			title: 'SWE',
			bullets: ['Shipped the billing API in TypeScript']
		}
	],
	skills: ['TypeScript']
});

describe('reviseInPlace', () => {
	it('returns no_provider when connection is missing', async () => {
		const result = await reviseInPlace(
			{
				profile,
				job,
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: 'I enjoy building reliable systems at Acme Cloud.'
			},
			null
		);
		expect(result.via).toBe('unchanged');
		expect(result.fallbackReason).toBe('no_provider');
	});

	it('passes jobSpec into the prompt beside the allowlist', async () => {
		let userJson = '';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(req: CompleteJsonInput) {
				userJson = req.messages.find((m) => m.role === 'user')?.content ?? '';
				return {
					text: 'At Acme Cloud I ship TypeScript systems on the billing API for Platform Engineer roles.'
				} as T;
			}
		};
		await reviseInPlace(
			{
				profile,
				job: {
					...job,
					rawText: 'Platform Engineer\nRequirements:\n- TypeScript\n- AWS\n'
				},
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: 'I enjoy building reliable systems at Acme Cloud.'
			},
			provider
		);
		const user = JSON.parse(userJson) as {
			jobSpec: { keywords: string[]; mustHave: string[]; excerpt: string };
			allowlist: string[];
		};
		expect(user.jobSpec.mustHave.some((item) => /typescript|aws/i.test(item))).toBe(true);
		expect(user.jobSpec.excerpt).not.toMatch(/this button/i);
		expect(user.allowlist.join('\n')).not.toMatch(/Invented Corp/);
	});

	it('rejects a letter rewrite that claims a JobSpec skill absent from history', async () => {
		const original = 'I enjoy building reliable systems at Acme Cloud.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					text: 'At Acme Cloud I shipped the billing API in TypeScript using Spring Boot and Kafka for Platform Engineer work.'
				} as T;
			}
		};
		const result = await reviseInPlace(
			{
				profile,
				job: {
					...job,
					rawText: 'Platform Engineer\nRequirements:\n- TypeScript\n- Spring Boot\n- Kafka\n'
				},
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: original
			},
			provider
		);
		expect(result.via).toBe('unchanged');
		expect(result.fallbackReason).toBe('ungrounded');
		expect(result.text).toBe(original);
	});

	it('rejects a rewrite that is only JobSpec vocabulary', async () => {
		const original = 'I enjoy building reliable systems at Acme Cloud.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					text: 'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.'
				} as T;
			}
		};
		const result = await reviseInPlace(
			{
				profile,
				job: {
					...job,
					jobTitle: 'Backend Engineer',
					rawText: 'Backend Engineer\nRequirements:\n- Kubernetes\n- Kafka\n',
					keywords: ['kubernetes', 'kafka']
				},
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: original
			},
			provider
		);
		expect(result.via).toBe('unchanged');
		expect(result.fallbackReason).toBe('ungrounded');
		expect(result.text).toBe(original);
	});

	it('rewrites when LLM output is grounded', async () => {
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					text: 'At Acme Cloud I ship TypeScript systems on the billing API for Platform Engineer roles.'
				} as T;
			}
		};
		const result = await reviseInPlace(
			{
				profile,
				job,
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: 'I enjoy building reliable systems at Acme Cloud.'
			},
			provider
		);
		expect(result.via).toBe('llm');
		expect(result.text).toMatch(/Acme Cloud/);
	});

	it('keeps original when rewrite fails grounding', async () => {
		const original = 'I enjoy building reliable systems at Acme Cloud.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					text: 'I personally invented cold fusion reactors across seventeen galaxies in 2019 with classified orbital yields.'
				} as T;
			}
		};
		const result = await reviseInPlace(
			{
				profile,
				job,
				approvedFacts: facts,
				lang: 'en',
				documentKind: 'letter',
				selectedText: original
			},
			provider
		);
		expect(result.via).toBe('unchanged');
		expect(result.fallbackReason).toBe('ungrounded');
		expect(result.text).toBe(original);
	});

	it.each([
		{
			lang: 'en' as const,
			action: 'clarify' as const,
			selectedText: 'I cut billing API latency by 20%.',
			suggestion: 'I cut billing API latency by 40%.',
			other: 'I cut reporting API latency by 40%.'
		},
		{
			lang: 'pt' as const,
			action: 'shorten' as const,
			selectedText: 'Em 2022, fiz a entrega da API de faturamento.',
			suggestion: 'Entreguei a API de faturamento em 2024.',
			other: 'Entreguei a API de relatórios em 2024.'
		}
	])(
		'rejects swapping in a number from another passage ($lang $action)',
		async ({ lang, action, selectedText, suggestion, other }) => {
			const provider: LlmProvider = {
				id: 'noop',
				async completeJson<T>() {
					return { text: suggestion } as T;
				}
			};
			const result = await reviseInPlace(
				{
					profile: {
						...profile,
						experience: [{ ...profile.experience[0]!, bullets: [selectedText, other] }]
					},
					job,
					approvedFacts: facts,
					lang,
					action,
					documentKind: 'cv',
					selectedText
				},
				provider
			);
			expect(result).toMatchObject({
				text: selectedText,
				via: 'unchanged',
				fallbackReason: 'ungrounded'
			});
		}
	);

	it('maps each provider error class to fallbackReason error and the matching errorCode', async () => {
		const original = 'I enjoy building reliable systems at Acme Cloud.';
		const cases: { error: unknown; errorCode: GenerationErrorCode }[] = [
			{ error: Object.assign(new Error('x'), { code: 'timeout' }), errorCode: 'timeout' },
			{ error: Object.assign(new Error('x'), { code: 'unauthorized' }), errorCode: 'unauthorized' },
			{
				error: Object.assign(new Error('x'), { code: 'model_not_found' }),
				errorCode: 'model_not_found'
			},
			{ error: Object.assign(new Error('x'), { code: 'unreachable' }), errorCode: 'unreachable' },
			{
				error: Object.assign(new Error('x'), { code: 'schema_invalid' }),
				errorCode: 'schema_invalid'
			},
			{
				error: Object.assign(new Error('x'), { code: 'invalid_json' }),
				errorCode: 'schema_invalid'
			},
			{ error: Object.assign(new Error('aborted'), { name: 'AbortError' }), errorCode: 'aborted' },
			{ error: Object.assign(new Error('429'), { status: 429 }), errorCode: 'rate_limited' },
			{ error: new Error('x'), errorCode: 'unknown' }
		];
		for (const { error, errorCode } of cases) {
			const result = await reviseInPlace(
				{
					profile,
					job,
					approvedFacts: facts,
					lang: 'en',
					documentKind: 'letter',
					selectedText: original
				},
				{
					id: 'noop',
					async completeJson<T>(): Promise<T> {
						throw error;
					}
				}
			);
			expect(result.via).toBe('unchanged');
			expect(result.fallbackReason).toBe('error');
			expect(result.errorCode).toBe(errorCode);
			expect(result.text).toBe(original);
		}
	});
});

describe('CV Shorten retention', () => {
	it.each([
		{
			lang: 'en' as const,
			original:
				'Used TypeScript to bring the nightly billing reconciliation time down from 12 minutes to 4 minutes.',
			good: 'Cut nightly billing reconciliation from 12 to 4 minutes with TypeScript.',
			bad: 'Cut nightly billing reconciliation from 12 to 4 seconds with TypeScript.'
		},
		{
			lang: 'pt' as const,
			original:
				'Usou TypeScript para reduzir o tempo da conciliação noturna de faturamento de 12 minutos para 4 minutos.',
			good: 'Reduziu a conciliação noturna de faturamento de 12 para 4 minutos com TypeScript.',
			bad: 'Reduziu a conciliação noturna de faturamento de 12 para 4 segundos com TypeScript.'
		}
	])(
		'keeps the unit when shortening a duration range ($lang)',
		async ({ lang, original, good, bad }) => {
			const input = {
				profile: {
					...profile,
					skills: ['TypeScript'],
					experience: [{ id: 'role', bullets: [original] }]
				},
				job: { ...job, rawText: 'TypeScript', keywords: ['TypeScript'] },
				approvedFacts: [],
				lang,
				action: 'shorten' as const,
				documentKind: 'cv' as const,
				selectedText: original
			};
			const offer = (text: string) =>
				reviseInPlace(input, {
					id: 'duration-test',
					async completeJson<T>() {
						return { text } as T;
					}
				});
			expect(await offer(good)).toMatchObject({ text: good, via: 'llm' });
			expect(await offer(bad)).toMatchObject({
				text: original,
				via: 'unchanged',
				fallbackReason: 'ungrounded'
			});
		}
	);

	it.each([
		['Improved billing reliability by 20%.', 'unchanged'],
		['Improved billing reliability by 20% using TypeScript and PostgreSQL.', 'unchanged'],
		['Improved billing reliability by 20% with TypeScript.', 'llm']
	])('checks candidate terms before offering %s', async (text, via) => {
		const original =
			'Used TypeScript in the billing system to improve the reliability of the service by 20%, in coordination with the billing team.';
		let prompt: Record<string, unknown> = {};
		const provider: LlmProvider = {
			id: 'retention-test',
			async completeJson<T>(req: CompleteJsonInput) {
				prompt = JSON.parse(req.messages.find((m) => m.role === 'user')!.content);
				return { text } as T;
			}
		};
		const result = await reviseInPlace(
			{
				profile: {
					...profile,
					skills: ['TypeScript', 'PostgreSQL', 'Java'],
					experience: [{ id: 'role', bullets: [original] }]
				},
				job: {
					...job,
					rawText: 'Requirements: TypeScript and Java',
					keywords: ['TypeScript', 'Java']
				},
				approvedFacts: [],
				lang: 'en',
				action: 'shorten',
				documentKind: 'cv',
				selectedText: original
			},
			provider
		);
		expect(prompt.retainTerms).toEqual(['TypeScript']);
		expect(result.via).toBe(via);
		expect(result.text).toBe(via === 'llm' ? text : original);
	});
});

describe('scoped CV edits preserve work qualifiers', () => {
	it.each([
		{
			lang: 'en' as const,
			action: 'shorten' as const,
			original:
				'In this role, co-developed a Python retry script with one teammate in a test sandbox, reducing reruns from 24 to 15 per week.',
			good: 'Co-developed a Python retry script with one teammate in a test sandbox, reducing reruns from 24 to 15 per week.',
			bad: 'Co-developed a Python retry script with one teammate, reducing reruns from 24 to 15 per week.'
		},
		{
			lang: 'pt' as const,
			action: 'clarify' as const,
			original:
				'Em ambiente de testes, codesenvolvi um script e reduzi as reexecuções de 24 para 15 por semana.',
			good: 'Codesenvolvi um script em ambiente de testes, reduzindo as reexecuções de 24 para 15 por semana.',
			bad: 'Desenvolvi um script em ambiente de testes, reduzindo as reexecuções de 24 para 15 por semana.'
		}
	])(
		'rejects scope drift even when another role contains the words ($lang)',
		async ({ lang, action, original, good, bad }) => {
			const input = {
				profile: {
					...profile,
					skills: ['Python'],
					experience: [
						{ id: 'scoped-role', bullets: [original] },
						{ id: 'other-role', bullets: [bad] }
					]
				},
				job,
				approvedFacts: [],
				lang,
				action,
				documentKind: 'cv' as const,
				selectedText: original
			};
			const offer = (text: string) =>
				reviseInPlace(input, {
					id: 'qualifier-test',
					async completeJson<T>() {
						return { text } as T;
					}
				});
			expect(await offer(good)).toMatchObject({ text: good, via: 'llm' });
			expect(await offer(bad)).toMatchObject({
				text: original,
				via: 'unchanged',
				fallbackReason: 'ungrounded'
			});
		}
	);
});

describe('scoped CV edits keep figures and credit with the original action', () => {
	it.each([
		{
			lang: 'en' as const,
			source: 'In staging, co-developed automation for 12 checks and wrote 4 runbooks.',
			good: 'In staging, jointly developed automation for 12 checks and drafted 4 runbooks.',
			bad: 'In staging, developed automation for 12 checks and co-authored 4 runbooks.'
		},
		{
			lang: 'en' as const,
			source: 'Co-developed automation for 12 checks and authored 4 runbooks.',
			good: 'Jointly developed automation for 12 checks and wrote 4 runbooks.',
			bad: 'Co-developed automation for 12 runbooks and authored 4 checks.'
		},
		{
			lang: 'pt' as const,
			source: 'Em homologação, codesenvolvi a automação de 12 verificações e redigi 4 guias.',
			good: 'Em homologação, codesenvolvi a automação de 12 verificações e escrevi 4 guias.',
			bad: 'Em homologação, codesenvolvi a automação de 12 guias e redigi 4 verificações.'
		},
		{
			lang: 'pt' as const,
			source: 'Preparei 18 relatórios semanais e revisei 7 painéis de monitoramento.',
			good: 'Preparei 18 relatórios e revisei 7 painéis.',
			bad: 'Preparei 18 painéis e revisei 7 relatórios.'
		}
	])(
		'accepts a faithful edit and rejects reassigned figures or credit ($lang)',
		async ({ lang, source, good, bad }) => {
			const input = {
				profile: emptyProfile({ experience: [{ id: 'scoped-role', bullets: [source] }] }),
				approvedFacts: [],
				lang,
				job: { source: 'paste' as const, rawText: '', keywords: [] },
				documentKind: 'cv' as const,
				action: 'clarify' as const,
				selectedText: source
			};
			const offer = (text: string) =>
				reviseInPlace(input, {
					id: 'count-binding-test',
					async completeJson<T>() {
						return { text } as T;
					}
				});
			expect(await offer(good)).toMatchObject({ text: good, via: 'llm' });
			expect(await offer(bad)).toMatchObject({
				text: source,
				via: 'unchanged',
				fallbackReason: 'ungrounded'
			});
		}
	);
});

describe('selected CV passage scope', () => {
	it.each([
		{
			lang: 'en' as const,
			original: 'Maintained the internal billing API and reviewed its release notes.',
			good: 'Maintained the billing API and reviewed release notes.',
			foreign: 'Built the payment gateway and maintained its deployment pipeline.',
			fragment: 'Built the payment gateway and maintained its deployment pipeline with care.'
		},
		{
			lang: 'pt' as const,
			original: 'Mantive a API interna de faturamento e revisei suas notas de versão.',
			good: 'Mantive a API de faturamento e revisei notas de versão.',
			foreign: 'Implementei o gateway de pagamentos e mantive seu pipeline.',
			fragment: 'Implementei o gateway de pagamentos e mantive seu pipeline com cuidado.'
		}
	])('keeps the selected role and rejects copied accomplishments ($lang)', async (fixture) => {
		const profile = emptyProfile({
			identity: { fullName: 'Fixture Name', email: 'fixture@example.com' },
			experience: [
				{ id: 'one', company: 'Northline', title: 'Engineer', bullets: [fixture.original] },
				{ id: 'two', company: 'Elsewhere', title: 'Engineer', bullets: [fixture.foreign] }
			]
		});
		let context: Record<string, unknown> = {};
		const offer = (
			text: string,
			selectedText = fixture.original,
			action: 'shorten' | 'clarify' | 'rewrite' = 'shorten'
		) =>
			reviseInPlace(
				{
					profile,
					job: { source: 'paste', rawText: '', keywords: [] },
					approvedFacts: [],
					lang: fixture.lang,
					documentKind: 'cv',
					action,
					selectedText,
					surroundingText: fixture.foreign
				},
				{
					id: 'fixture',
					async completeJson<T>(req: CompleteJsonInput) {
						context = JSON.parse(req.messages[1].content);
						return { text } as T;
					}
				}
			);
		expect(await offer(fixture.good)).toMatchObject({ text: fixture.good, via: 'llm' });
		expect(context.allowlist).toEqual([fixture.original]);
		expect(context.surroundingText).toBeNull();
		expect(JSON.stringify(context)).not.toContain(fixture.foreign);
		expect(JSON.stringify(context)).not.toContain('fixture@example.com');
		expect(await offer(fixture.foreign)).toMatchObject({
			text: fixture.original,
			via: 'unchanged',
			fallbackReason: 'ungrounded'
		});
		expect(await offer(fixture.fragment, fixture.original, 'clarify')).toMatchObject({
			text: fixture.original,
			via: 'unchanged',
			fallbackReason: 'ungrounded'
		});
		// Previously edited text still has no right to take a different passage.
		expect(await offer(fixture.foreign, fixture.good, 'clarify')).toMatchObject({
			text: fixture.good,
			via: 'unchanged',
			fallbackReason: 'ungrounded'
		});
		expect(await offer(fixture.original, fixture.original, 'clarify')).toMatchObject({
			via: 'unchanged',
			fallbackReason: 'incomplete'
		});
	});
});
