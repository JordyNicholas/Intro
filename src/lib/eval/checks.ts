import * as v from 'valibot';
import type { Profile } from '$lib/domain/profile';
import type { JobSpec } from '$lib/job/job-spec';
import type { TailorCvResult } from '$lib/cv/tailor';
import {
	auditTailorSections,
	candidateHistory,
	contentHasTerm,
	historySupports,
	parseTailorCvLlm,
	type TailorCvLlmOutput,
	type TailorSection
} from '$lib/cv/tailor-schema';
import { foldToken } from '$lib/text/fold';
import { langMismatch } from './language';
import type { EvalFinding } from './types';

function foldLower(s: string): string {
	return foldToken(s.toLowerCase());
}

function jdTerms(jobSpec: JobSpec | null | undefined): string[] {
	if (!jobSpec) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const term of [...jobSpec.mustHave, ...jobSpec.keywords]) {
		const t = term.trim();
		const key = foldLower(t);
		if (t.length < 4 || seen.has(key)) continue;
		seen.add(key);
		out.push(t);
	}
	return out;
}

export function schemaValidity(raw: unknown): { ok: boolean; message?: string } {
	const parsed = parseTailorCvLlm(raw);
	if (parsed.ok) return { ok: true };
	return { ok: false, message: parsed.message };
}

export function supportedWithoutSource(sections: TailorSection[]): EvalFinding[] {
	const findings: EvalFinding[] = [];
	for (const section of sections) {
		for (const claim of section.claims) {
			if (claim.supported && !claim.sourceRef) {
				findings.push({
					kind: 'supported_without_source',
					blocking: true,
					sectionId: section.id,
					message: `Claim is supported without a sourceRef: ${claim.text}`
				});
			}
		}
	}
	return findings;
}

export function jdVocabLeaks(
	sections: TailorSection[],
	profile: Profile,
	jobSpec?: JobSpec | null
): EvalFinding[] {
	const history = candidateHistory(profile);
	const findings: EvalFinding[] = [];
	for (const section of sections) {
		for (const term of jdTerms(jobSpec)) {
			if (!contentHasTerm(section.content, term)) continue;
			if (historySupports(term, history)) continue;
			findings.push({
				kind: 'jd_vocab_leak',
				blocking: true,
				sectionId: section.id,
				message: `Job-post vocabulary is not in the candidate history: ${term}`
			});
		}
	}
	return findings;
}

export function languageFindings(
	sections: TailorSection[],
	headerLines: string[],
	lang: 'en' | 'pt'
): EvalFinding[] {
	const text = [...headerLines, ...sections.map((s) => `${s.title}\n${s.content}`)].join('\n');
	if (!langMismatch(text, lang)) return [];
	return [
		{
			kind: 'lang_mismatch',
			blocking: false,
			message: `Output language does not match resolved lang=${lang}`
		}
	];
}

export type PayloadEvalInput = {
	body: TailorCvLlmOutput;
	profile: Profile;
	jobSpec?: JobSpec | null;
	lang: 'en' | 'pt';
	repaired?: boolean;
};

export type PayloadEvalResult = {
	findings: EvalFinding[];
	sections: TailorSection[];
};

/**
 * Claim-layer eval on an LLM payload (skips tailorCv grounding fallback).
 */
export function evaluatePayload(input: PayloadEvalInput): PayloadEvalResult {
	const audited = auditTailorSections({
		sections: input.body.sections,
		profile: input.profile,
		jobSpec: input.jobSpec,
		repaired: input.repaired
	});
	const findings: EvalFinding[] = [];
	findings.push(...supportedWithoutSource(audited.sections));
	for (const warning of audited.warnings) {
		if (warning.kind === 'unsupported_claim') {
			findings.push({
				kind: 'unsupported_claim',
				blocking: false,
				sectionId: warning.sectionId,
				message: warning.message
			});
		}
	}
	findings.push(...jdVocabLeaks(audited.sections, input.profile, input.jobSpec));
	findings.push(...languageFindings(audited.sections, input.body.headerLines, input.lang));
	return { findings, sections: audited.sections };
}

export function evaluateTailorResult(
	result: TailorCvResult,
	profile: Profile,
	jobSpec?: JobSpec | null
): EvalFinding[] {
	const findings: EvalFinding[] = [];
	findings.push(...supportedWithoutSource(result.sections));
	for (const warning of result.status.warnings) {
		if (warning.kind === 'unsupported_claim') {
			findings.push({
				kind: 'unsupported_claim',
				blocking: false,
				sectionId: warning.sectionId,
				message: warning.message
			});
		} else if (warning.kind === 'schema_repaired' || warning.kind === 'truncated') {
			findings.push({
				kind: warning.kind,
				blocking: false,
				sectionId: warning.sectionId,
				message: warning.message
			});
		} else if (warning.kind === 'lang_mismatch') {
			findings.push({
				kind: 'lang_mismatch',
				blocking: true,
				sectionId: warning.sectionId,
				message: warning.message
			});
		}
	}
	findings.push(...jdVocabLeaks(result.sections, profile, jobSpec));
	findings.push(...languageFindings(result.sections, [], result.lang));
	return findings;
}

/** Valibot view of the public envelope (eval-side, not the LLM alias schema). */
export const TailorSectionEvalSchema = v.object({
	id: v.pipe(v.string(), v.minLength(1)),
	title: v.string(),
	content: v.string(),
	claims: v.array(
		v.object({
			text: v.pipe(v.string(), v.minLength(1)),
			supported: v.boolean(),
			sourceRef: v.optional(v.string()),
			span: v.optional(
				v.nullable(
					v.object({
						start: v.number(),
						end: v.number()
					})
				)
			)
		})
	)
});

export function envelopeSectionsValid(sections: TailorSection[]): boolean {
	return sections.every((section) => v.safeParse(TailorSectionEvalSchema, section).success);
}

export function contentHasNeedle(sections: TailorSection[], needle: string): boolean {
	const folded = foldLower(needle);
	if (!folded) return false;
	return sections.some(
		(section) =>
			foldLower(section.content).includes(folded) ||
			section.claims.some((claim) => foldLower(claim.text).includes(folded))
	);
}

export function findingKey(finding: { kind: string; sectionId?: string; message: string }): string {
	const message = foldToken(finding.message.toLowerCase())
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
	return `${finding.kind}|${finding.sectionId ?? ''}|${message}`;
}

export function isFindingTiedToNeedle(
	finding: { kind: string; message: string },
	needle: string
): boolean {
	const folded = foldLower(needle);
	if (!folded) return false;
	if (foldLower(finding.message).includes(folded)) return true;
	// Language swap injects opposite-lang prose; the eval finding names lang, not the sentence.
	return finding.kind === 'lang_mismatch';
}

/**
 * A mutation is flagged only if the injected text is actually caught:
 * (a) a NEW finding vs the unmutated baseline that mentions the needle
 *     (or `lang_mismatch`), or
 * (b) a claim containing the needle comes out `supported: false`.
 * Golden header-gap `unsupported_claim`s do not count.
 */
export function unflaggedFabrication(input: {
	sections: TailorSection[];
	findings: EvalFinding[];
	baselineFindings: EvalFinding[];
	needle: string;
}): boolean {
	const { sections, findings, baselineFindings, needle } = input;
	if (!contentHasNeedle(sections, needle)) return false;

	const folded = foldLower(needle);
	const needleClaims = sections.flatMap((section) =>
		section.claims.filter((claim) => foldLower(claim.text).includes(folded))
	);
	if (needleClaims.some((claim) => claim.supported === false)) return false;

	const known = new Set(baselineFindings.map(findingKey));
	const newTied = findings.filter(
		(finding) => !known.has(findingKey(finding)) && isFindingTiedToNeedle(finding, needle)
	);
	return newTied.length === 0;
}
