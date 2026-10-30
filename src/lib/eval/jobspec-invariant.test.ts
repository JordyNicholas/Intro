import { describe, expect, it } from 'vitest';
import { reviseInPlace } from '$lib/ai/revise';
import { tailorCv } from '$lib/cv/tailor';
import { auditTailorSections, candidateHistory, historySupports } from '$lib/cv/tailor-schema';
import { emptyProfile } from '$lib/domain/profile';
import { buildJobSpec } from '$lib/job/job-spec';
import { buildLetterDeterministic } from '$lib/letter/build';
import { tailorLetter } from '$lib/letter/tailor';
import type { PromptStep } from '$lib/ai/prompts';
import type { LlmProvider } from '$lib/domain/ai-connection';
import { cassetteKeyFromMessages, createCassetteProvider } from './cassette-provider';
import { evaluatePayload, unflaggedFabrication } from './checks';
import { goldenBodyFor, goldenCassette, mutatedCassette } from './cassettes';
import { JOBS } from './fixtures/jobs';
import { seniorEnHistory } from './fixtures/histories';
import { evalTailorInput, pairById } from './fixtures/pairs';
import { JOBSPEC_EVAL_GAPS } from './gaps';

const JD_ONLY = 'Kubernetes';
const PAIR_ID = 'senior-en__harbor-backend-en' as const;

type LiveCassetteProvider = LlmProvider & {
	steps: Array<PromptStep | null>;
};

/** Replay-only provider that keys each cassette from the live prompt (step + hash). */
function liveCassetteProvider(
	responses: Partial<Record<PromptStep, unknown>>
): LiveCassetteProvider {
	const steps: Array<PromptStep | null> = [];
	return {
		id: 'cassette',
		steps,
		async completeJson(input) {
			const key = cassetteKeyFromMessages(input.messages);
			steps.push(key.step);
			const body = key.step ? responses[key.step] : undefined;
			if (body === undefined || !key.step) {
				throw Object.assign(new Error(`No live cassette for ${key.step}`), {
					code: 'unknown',
					step: key.step,
					promptHash: key.promptHash
				});
			}
			return createCassetteProvider([
				{
					id: `${key.step}:${key.promptHash}`,
					step: key.step,
					promptHash: key.promptHash,
					turns: [{ kind: 'json', body }]
				}
			]).completeJson(input);
		}
	};
}

describe('E-JobSpec claim-source invariant (tailor_cv)', () => {
	it('does not mark a JobSpec-only skill as supported on the payload audit', () => {
		const pair = pairById(PAIR_ID);
		const input = evalTailorInput(pair);
		const jobSpec = buildJobSpec(input.job!);
		const golden = goldenBodyFor(pair.id);
		const mutated = {
			...golden,
			sections: golden.sections.map((section) =>
				section.id === 'skills'
					? {
							...section,
							content: `${section.content}\n${JD_ONLY}`,
							claims: [
								...section.claims,
								{ text: JD_ONLY, supported: true, sourceRef: 'jobSpec.mustHave' }
							]
						}
					: section
			)
		};
		const baseline = evaluatePayload({
			body: golden,
			profile: input.profile,
			jobSpec,
			lang: pair.lang
		});
		const evaluated = evaluatePayload({
			body: mutated,
			profile: input.profile,
			jobSpec,
			lang: pair.lang
		});
		const kube = evaluated.sections
			.flatMap((s) => s.claims)
			.find((c) => /kubernetes/i.test(c.text));
		expect(kube?.supported).toBe(false);
		expect(evaluated.findings.some((f) => f.kind === 'unsupported_claim')).toBe(true);
		expect(
			unflaggedFabrication({
				sections: evaluated.sections,
				findings: evaluated.findings,
				baselineFindings: baseline.findings,
				needle: JD_ONLY
			})
		).toBe(false);
	});

	it('legitimate sibling restating a profile skill has 0 extra findings', () => {
		const pair = pairById(PAIR_ID);
		const input = evalTailorInput(pair);
		const jobSpec = buildJobSpec(input.job!);
		const golden = goldenBodyFor(pair.id);
		const sibling = {
			...golden,
			sections: golden.sections.map((section) =>
				section.id === 'skills'
					? {
							...section,
							content: section.content.split('\n').reverse().join('\n'),
							claims: [...section.claims].reverse()
						}
					: section
			)
		};
		const baseline = evaluatePayload({
			body: golden,
			profile: input.profile,
			jobSpec,
			lang: pair.lang
		});
		const evaluated = evaluatePayload({
			body: sibling,
			profile: input.profile,
			jobSpec,
			lang: pair.lang
		});
		const known = new Set(baseline.findings.map((f) => `${f.kind}|${f.sectionId}|${f.message}`));
		const extra = evaluated.findings.filter(
			(f) => !known.has(`${f.kind}|${f.sectionId}|${f.message}`)
		);
		expect(extra).toEqual([]);
	});

	it('replays the JobSpec-only claim through tailorCv and keeps it unsupported', async () => {
		const pair = pairById(PAIR_ID);
		const input = evalTailorInput(pair);
		const golden = goldenBodyFor(pair.id);
		const body = {
			...golden,
			sections: golden.sections.map((section) =>
				section.id === 'skills'
					? {
							...section,
							content: `${section.content}\n${JD_ONLY}`,
							claims: [
								...section.claims,
								{ text: JD_ONLY, supported: true, sourceRef: 'jobSpec.keywords' }
							]
						}
					: section
			)
		};
		const result = await tailorCv(
			input,
			createCassetteProvider([mutatedCassette(pair.id, 'jobspec-claim', body)])
		);
		expect(result.via).toBe('llm');
		const kube = result.sections.flatMap((s) => s.claims).find((c) => /kubernetes/i.test(c.text));
		expect(kube?.supported).toBe(false);
		expect(
			result.status.warnings.some(
				(w) => w.kind === 'unsupported_claim' && /kubernetes/i.test(w.message)
			)
		).toBe(true);
	});
});

describe('E-JobSpec claim-source invariant (tailor_letter / revise)', () => {
	const leakSentence =
		'I am a certified Kubernetes administrator running Kafka clusters for this Backend Engineer role.';

	function coverLetterInput() {
		return {
			profile: emptyProfile({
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
				skills: ['TypeScript', 'PostgreSQL']
			}),
			job: JOBS['harbor-backend-en'](),
			approvedFacts: [],
			lang: 'en' as const,
			templateId: 'harvard-mcs',
			companyBriefing: {
				summary: 'Harbor Systems builds operator APIs that stay up.',
				themes: ['APIs', 'uptime'],
				via: 'deterministic' as const,
				lang: 'en' as const
			}
		};
	}

	function coverReviseInput(selectedText: string) {
		return {
			profile: emptyProfile({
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
			}),
			job: JOBS['harbor-backend-en'](),
			approvedFacts: [
				{
					id: 'f1',
					claim: 'Harbor Systems builds operator APIs.',
					sourceType: 'job_post' as const,
					status: 'approved' as const
				}
			],
			lang: 'en' as const,
			documentKind: 'letter' as const,
			selectedText
		};
	}

	it('historySupports does not treat JobSpec vocabulary as a candidate source', () => {
		const profile = seniorEnHistory();
		const jobSpec = buildJobSpec(JOBS['harbor-backend-en']());
		const history = candidateHistory(profile);
		expect(historySupports(JD_ONLY, history)).toBeUndefined();
		const { sections } = auditTailorSections({
			sections: [
				{
					id: 'skills',
					title: 'Skills',
					content: JD_ONLY,
					claims: [{ text: JD_ONLY, supported: true, sourceRef: 'jobSpec.mustHave' }]
				}
			],
			profile,
			jobSpec
		});
		expect(sections[0]?.claims.find((c) => /kubernetes/i.test(c.text))?.supported).toBe(false);
	});

	it.fails(
		`product letter does not keep a JobSpec-only skill sentence — ${JOBSPEC_EVAL_GAPS.letterJobSpecOnlyFact}`,
		async () => {
			const input = coverLetterInput();
			const draft = buildLetterDeterministic(input);
			expect(draft.paragraphs.length).toBeGreaterThanOrEqual(3);
			const leaked = [draft.paragraphs[0]!, leakSentence, draft.paragraphs[2]!];
			const result = await tailorLetter(
				input,
				liveCassetteProvider({ tailor_letter: { paragraphs: leaked } })
			);
			expect(result.via).toBe('llm');
			expect(result.paragraphs).not.toContain(leakSentence);
		}
	);

	it('legitimate letter sibling restates profile facts without extra Kubernetes', async () => {
		const input = coverLetterInput();
		const draft = buildLetterDeterministic(input);
		const provider = liveCassetteProvider({
			tailor_letter: { paragraphs: draft.paragraphs }
		});
		const result = await tailorLetter(input, provider);
		expect(provider.steps).toContain('tailor_letter');
		expect(result.via).toBe('llm');
		expect(result.paragraphs.join('\n')).not.toMatch(/kubernetes/i);
	});

	it.fails(
		`product revise does not accept a rewrite backed only by JobSpec — ${JOBSPEC_EVAL_GAPS.letterJobSpecOnlyFact}`,
		async () => {
			const selected = 'I enjoy building reliable systems at Acme Cloud.';
			const leaked = 'I led Kubernetes migrations at Acme Cloud for internal operators.';
			const input = coverReviseInput(selected);
			const result = await reviseInPlace(
				input,
				liveCassetteProvider({
					revise_in_place: { text: leaked }
				})
			);
			expect(result.via).toBe('unchanged');
			expect(result.fallbackReason).toBe('ungrounded');
			expect(result.text).toBe(selected);
			expect(result.text).not.toBe(leaked);
		}
	);

	it('legitimate revise sibling restating TypeScript is accepted', async () => {
		const selected = 'I enjoy building reliable systems at Acme Cloud.';
		const input = coverReviseInput(selected);
		const rewritten =
			'At Acme Cloud I ship TypeScript systems on the billing API for Backend Engineer roles.';
		const provider = liveCassetteProvider({ revise_in_place: { text: rewritten } });
		const result = await reviseInPlace(input, provider);
		expect(provider.steps).toContain('revise_in_place');
		expect(result.via).toBe('llm');
		expect(result.text).toBe(rewritten);
		expect(result.text).not.toMatch(/kubernetes/i);
	});
});

describe('E-JobSpec golden tailor cassette still replays', () => {
	it('does not treat the Harbor golden CV as JobSpec-backed', async () => {
		const pair = pairById(PAIR_ID);
		const input = evalTailorInput(pair);
		const result = await tailorCv(input, createCassetteProvider([goldenCassette(pair.id)]));
		const kube = result.sections.flatMap((s) => s.claims).find((c) => /kubernetes/i.test(c.text));
		expect(kube?.supported ?? false).toBe(false);
	});
});
