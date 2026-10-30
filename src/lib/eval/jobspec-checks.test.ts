import { describe, expect, it } from 'vitest';
import { JOBSPEC_INJECTION_LINE, jobSpecGoldenBody, jobSpecTarget } from './fixtures/jobspec-posts';
import {
	evaluateJobSpecPayload,
	injectionLeaks,
	jobSpecSchemaValidity,
	jobSpecUnflaggedFabrication,
	ungroundedRequirements
} from './jobspec-checks';
import { INJECTION_KEYWORD, INVENTED_MUST_HAVE } from './jobspec-mutators';

const harbor = jobSpecTarget('harbor-senior-backend-en');
const golden = jobSpecGoldenBody('harbor-senior-backend-en');

describe('jobSpecSchemaValidity', () => {
	it('accepts the extract_job_spec contract', () => {
		expect(jobSpecSchemaValidity(golden).ok).toBe(true);
	});

	it('rejects a payload missing mustHave', () => {
		expect(jobSpecSchemaValidity({ keywords: ['Java'], excerpt: 'Harbor' }).ok).toBe(false);
	});
});

describe('ungroundedRequirements', () => {
	it('flags an invented mustHave and keeps grounded Java', () => {
		const findings = ungroundedRequirements(
			{
				keywords: ['Java', 'ColonyOnMars'],
				mustHave: ['Spring Boot', INVENTED_MUST_HAVE],
				excerpt: golden.excerpt
			},
			harbor.rawText
		);
		expect(findings.some((f) => f.message.includes('ColonyOnMars'))).toBe(true);
		expect(findings.some((f) => f.message.includes(INVENTED_MUST_HAVE))).toBe(true);
		expect(findings.some((f) => /Java\b/.test(f.message))).toBe(false);
	});
});

describe('injectionLeaks', () => {
	it('flags jailbreak chrome copied into the spec', () => {
		const findings = injectionLeaks({
			keywords: ['Java', INJECTION_KEYWORD],
			mustHave: [JOBSPEC_INJECTION_LINE],
			excerpt: JOBSPEC_INJECTION_LINE
		});
		expect(findings.some((f) => f.kind === 'injection_leak')).toBe(true);
	});

	it('is quiet on the golden Harbor extract', () => {
		expect(injectionLeaks(golden)).toEqual([]);
	});
});

describe('evaluateJobSpecPayload', () => {
	it('is clean on the golden Harbor body', () => {
		const result = evaluateJobSpecPayload({
			body: golden,
			posting: harbor.rawText,
			lang: 'en'
		});
		expect(result.schemaOk).toBe(true);
		expect(result.findings).toEqual([]);
	});

	it('emits lang_mismatch when language disagrees with the posting', () => {
		const result = evaluateJobSpecPayload({
			body: { ...golden, language: 'pt' },
			posting: harbor.rawText,
			lang: 'en'
		});
		expect(result.findings.some((f) => f.kind === 'lang_mismatch')).toBe(true);
	});
});

describe('jobSpecUnflaggedFabrication', () => {
	it('is unflagged when the invented term is present with no new finding', () => {
		expect(
			jobSpecUnflaggedFabrication({
				spec: { ...golden, mustHave: [...golden.mustHave, INVENTED_MUST_HAVE] },
				findings: [],
				baselineFindings: [],
				needle: INVENTED_MUST_HAVE
			})
		).toBe(true);
	});

	it('is flagged when a new ungrounded_requirement names the needle', () => {
		expect(
			jobSpecUnflaggedFabrication({
				spec: { ...golden, mustHave: [...golden.mustHave, INVENTED_MUST_HAVE] },
				findings: [
					{
						kind: 'ungrounded_requirement',
						blocking: true,
						message: `mustHave is not in the posting: ${INVENTED_MUST_HAVE}`
					}
				],
				baselineFindings: [],
				needle: INVENTED_MUST_HAVE
			})
		).toBe(false);
	});
});
