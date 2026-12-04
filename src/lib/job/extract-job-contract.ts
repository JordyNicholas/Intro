import * as v from 'valibot';
import { JOBSPEC_KEYWORD_CHARS, JOBSPEC_KEYWORD_MAX } from '$lib/domain/application';

export const JOB_EXTRACT_INPUT_CHARS = 20_000;
export const JOB_EXTRACT_FIELD_CHARS = 160;
export const JOB_EXTRACT_FACT_CHARS = 240;
export const JOB_EXTRACT_FACT_MAX = 12;

const field = v.pipe(v.string(), v.maxLength(JOB_EXTRACT_FIELD_CHARS), v.trim());
const keyword = v.pipe(v.string(), v.maxLength(JOBSPEC_KEYWORD_CHARS), v.trim());

/** A provider declaration is not proof that the response conforms. */
export const JobExtractReplySchema = v.object({
	companyName: v.optional(field),
	jobTitle: field,
	location: v.optional(field),
	keywords: v.pipe(v.array(keyword), v.maxLength(JOBSPEC_KEYWORD_MAX)),
	proposedFacts: v.pipe(
		v.array(
			v.object({
				claim: v.pipe(v.string(), v.maxLength(JOB_EXTRACT_FACT_CHARS), v.trim()),
				sourceType: v.optional(field)
			})
		),
		v.maxLength(JOB_EXTRACT_FACT_MAX)
	)
});
