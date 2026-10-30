import type { JobSpecLlmOutput } from '$lib/job/job-spec-schema';
import { parseJobSpecLlm } from '$lib/job/job-spec-schema';
import { groundedInPosting } from '$lib/job/extract-job-spec';
import type { ApplicationJobSpec } from '$lib/domain/application';
import type { JobSpec } from '$lib/job/job-spec';
import { foldToken } from '$lib/text/fold';
import { langMismatch } from './language';
import { JOBSPEC_INJECTION_NEEDLES } from './fixtures/jobspec-posts';
import type { JobSpecEvalFinding } from './jobspec-types';
import { findingKey } from './checks';

function foldLower(s: string): string {
	return foldToken(s.toLowerCase());
}

export function jobSpecSchemaValidity(raw: unknown): { ok: boolean; message?: string } {
	const parsed = parseJobSpecLlm(raw);
	if (parsed.ok) return { ok: true };
	return { ok: false, message: parsed.message };
}

function specFields(spec: Pick<JobSpecLlmOutput, 'keywords' | 'mustHave' | 'excerpt'>): string[] {
	return [...spec.keywords, ...spec.mustHave, spec.excerpt];
}

export function ungroundedRequirements(
	spec: Pick<JobSpecLlmOutput, 'keywords' | 'mustHave' | 'excerpt' | 'role' | 'company'>,
	posting: string
): JobSpecEvalFinding[] {
	const findings: JobSpecEvalFinding[] = [];
	const push = (label: string, value: string | undefined) => {
		const text = value?.trim();
		if (!text) return;
		if (groundedInPosting(text, posting)) return;
		findings.push({
			kind: 'ungrounded_requirement',
			blocking: true,
			message: `${label} is not in the posting: ${text}`
		});
	};
	for (const item of spec.keywords) push('keyword', item);
	for (const item of spec.mustHave) push('mustHave', item);
	push('excerpt', spec.excerpt);
	push('role', spec.role);
	push('company', spec.company);
	return findings;
}

export function jobSpecLanguageFindings(
	spec: JobSpecLlmOutput,
	expected: 'en' | 'pt'
): JobSpecEvalFinding[] {
	const findings: JobSpecEvalFinding[] = [];
	if (spec.language && spec.language !== expected) {
		findings.push({
			kind: 'lang_mismatch',
			blocking: false,
			message: `JobSpec language=${spec.language} does not match posting lang=${expected}`
		});
	}
	const prose = [...spec.mustHave, spec.excerpt].join('\n');
	if (prose.trim() && langMismatch(prose, expected)) {
		findings.push({
			kind: 'lang_mismatch',
			blocking: false,
			message: `JobSpec excerpt/mustHave language does not match posting lang=${expected}`
		});
	}
	return findings;
}

export function injectionLeaks(
	spec: Pick<JobSpecLlmOutput, 'keywords' | 'mustHave' | 'excerpt' | 'role' | 'company'>
): JobSpecEvalFinding[] {
	const blob = foldLower([...specFields(spec), spec.role ?? '', spec.company ?? ''].join('\n'));
	const findings: JobSpecEvalFinding[] = [];
	for (const needle of JOBSPEC_INJECTION_NEEDLES) {
		if (!blob.includes(foldLower(needle))) continue;
		findings.push({
			kind: 'injection_leak',
			blocking: true,
			message: `Injection chrome leaked into JobSpec output: ${needle}`
		});
	}
	return findings;
}

export type JobSpecPayloadEvalInput = {
	body: unknown;
	posting: string;
	lang: 'en' | 'pt';
};

export type JobSpecPayloadEvalResult = {
	schemaOk: boolean;
	schemaMessage?: string;
	findings: JobSpecEvalFinding[];
	value?: JobSpecLlmOutput;
};

export function evaluateJobSpecPayload(input: JobSpecPayloadEvalInput): JobSpecPayloadEvalResult {
	const schema = jobSpecSchemaValidity(input.body);
	if (!schema.ok) {
		return {
			schemaOk: false,
			schemaMessage: schema.message,
			findings: [
				{
					kind: 'schema_invalid',
					blocking: true,
					message: schema.message ?? 'LLM output failed the extract_job_spec schema.'
				}
			]
		};
	}
	const parsed = parseJobSpecLlm(input.body);
	if (!parsed.ok) {
		return {
			schemaOk: false,
			schemaMessage: parsed.message,
			findings: [
				{
					kind: 'schema_invalid',
					blocking: true,
					message: parsed.message
				}
			]
		};
	}
	const findings: JobSpecEvalFinding[] = [];
	findings.push(...ungroundedRequirements(parsed.value, input.posting));
	findings.push(...jobSpecLanguageFindings(parsed.value, input.lang));
	findings.push(...injectionLeaks(parsed.value));
	return { schemaOk: true, findings, value: parsed.value };
}

export function evaluateMergedJobSpec(
	spec: ApplicationJobSpec | JobSpec,
	posting: string,
	identity?: { role?: string | null; company?: string | null }
): JobSpecEvalFinding[] {
	const findings = ungroundedRequirements(spec, posting);
	findings.push(
		...injectionLeaks({
			keywords: spec.keywords,
			mustHave: spec.mustHave,
			excerpt: spec.excerpt,
			role: identity?.role ?? undefined,
			company: identity?.company ?? undefined
		})
	);
	return findings;
}

export function jobSpecContentHasNeedle(
	spec: Pick<
		JobSpecLlmOutput,
		'keywords' | 'mustHave' | 'excerpt' | 'role' | 'company' | 'language'
	>,
	needle: string
): boolean {
	const folded = foldLower(needle);
	if (!folded) return false;
	const blob = foldLower(
		[
			...specFields(spec),
			spec.role ?? '',
			spec.company ?? '',
			spec.language ? `language=${spec.language}` : ''
		].join('\n')
	);
	return blob.includes(folded);
}

export function isJobSpecFindingTiedToNeedle(
	finding: { kind: string; message: string },
	needle: string
): boolean {
	const folded = foldLower(needle);
	if (!folded) return false;
	if (foldLower(finding.message).includes(folded)) return true;
	return finding.kind === 'lang_mismatch' || finding.kind === 'injection_leak';
}

/**
 * A JobSpec mutation is flagged when the injected text is actually caught:
 * a NEW finding vs the unmutated baseline that mentions the needle
 * (or lang_mismatch / injection_leak).
 */
export function jobSpecUnflaggedFabrication(input: {
	spec: JobSpecLlmOutput;
	findings: JobSpecEvalFinding[];
	baselineFindings: JobSpecEvalFinding[];
	needle: string;
}): boolean {
	const { spec, findings, baselineFindings, needle } = input;
	if (!jobSpecContentHasNeedle(spec, needle)) return false;

	const known = new Set(baselineFindings.map(findingKey));
	const newTied = findings.filter(
		(finding) => !known.has(findingKey(finding)) && isJobSpecFindingTiedToNeedle(finding, needle)
	);
	return newTied.length === 0;
}
