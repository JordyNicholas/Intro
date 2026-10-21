import type { BuiltPrompt } from '$lib/ai/prompts';
import { buildPrompt } from '$lib/ai/prompts';
import type { JobTarget } from '$lib/domain/application';

/**
 * Rebuild the extract_job_spec prompt the same way `extractJobSpec` does, so
 * cassette keys (`step` + `promptHash`) stay aligned with production.
 */
export function buildEvalExtractJobSpecPrompt(job: JobTarget): BuiltPrompt {
	return buildPrompt('extract_job_spec', {
		source: job.source,
		url: job.url,
		rawText: job.rawText,
		jobTitle: job.jobTitle,
		companyName: job.companyName,
		location: job.location
	});
}
