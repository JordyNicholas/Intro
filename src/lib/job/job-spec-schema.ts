import * as v from 'valibot';
import type { ApplicationLang } from '$lib/domain/application';

export type JobSpecLlmOutput = {
	keywords: string[];
	mustHave: string[];
	excerpt: string;
	role?: string;
	company?: string;
	language?: ApplicationLang;
};

const JobSpecLlmSchema = v.object({
	keywords: v.array(v.string()),
	mustHave: v.array(v.string()),
	excerpt: v.string(),
	role: v.optional(v.string()),
	company: v.optional(v.string()),
	language: v.optional(v.picklist(['en', 'pt']))
});

function issueMessage(issues: v.BaseIssue<unknown>[]): string {
	return issues
		.map((issue) => issue.message)
		.filter(Boolean)
		.slice(0, 4)
		.join('; ');
}

export function parseJobSpecLlm(
	raw: unknown
): { ok: true; value: JobSpecLlmOutput } | { ok: false; message: string } {
	const parsed = v.safeParse(JobSpecLlmSchema, raw);
	if (!parsed.success) {
		return {
			ok: false,
			message: issueMessage(parsed.issues) || 'LLM output failed the extract_job_spec schema.'
		};
	}
	const out = parsed.output;
	return {
		ok: true,
		value: {
			keywords: out.keywords.map((item) => item.trim()).filter(Boolean),
			mustHave: out.mustHave.map((item) => item.trim()).filter(Boolean),
			excerpt: out.excerpt.trim(),
			role: out.role?.trim() || undefined,
			company: out.company?.trim() || undefined,
			language: out.language
		}
	};
}
