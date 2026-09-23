import * as v from 'valibot';
import { cryptoRandomId } from './profile';

export const JobTargetSchema = v.object({
	source: v.picklist(['url', 'paste']),
	url: v.optional(v.string()),
	rawText: v.string(),
	companyName: v.optional(v.string()),
	jobTitle: v.optional(v.string()),
	location: v.optional(v.string()),
	keywords: v.array(v.string())
});

export const CompanyFactSchema = v.object({
	id: v.string(),
	claim: v.string(),
	sourceType: v.picklist(['job_post', 'company_site', 'about_page', 'user_notes', 'linkedin']),
	sourceUrl: v.optional(v.string()),
	status: v.picklist(['proposed', 'approved', 'rejected']),
	/** How the claim was produced — optional for older stored apps. */
	via: v.optional(v.picklist(['deterministic', 'llm']))
});

/** Intermediate narrative for tailor steps — synthesized from facts, never invented freely. */
export const CompanyBriefingSchema = v.object({
	summary: v.string(),
	themes: v.array(v.string()),
	toneNotes: v.optional(v.string()),
	via: v.optional(v.picklist(['deterministic', 'llm'])),
	updatedAt: v.optional(v.string())
});

export const ApplicationOutputSchema = v.picklist(['cv', 'letter']);

export const ApplicationSchema = v.object({
	id: v.string(),
	createdAt: v.string(),
	updatedAt: v.string(),
	profileId: v.optional(v.string()),
	templateId: v.optional(v.string()),
	letterTemplateId: v.optional(v.string()),
	label: v.string(),
	job: JobTargetSchema,
	companyWebsite: v.optional(v.string()),
	companyNotes: v.optional(v.string()),
	companyFacts: v.array(CompanyFactSchema),
	companyBriefing: v.optional(CompanyBriefingSchema),
	outputs: v.array(ApplicationOutputSchema),
	status: v.picklist(['draft', 'ready_to_generate', 'generated']),
	cvHtml: v.optional(v.string()),
	cvLang: v.optional(v.picklist(['en', 'pt'])),
	letterHtml: v.optional(v.string()),
	letterLang: v.optional(v.picklist(['en', 'pt'])),
	letterVia: v.optional(v.picklist(['deterministic', 'llm']))
});

export type JobTarget = v.InferOutput<typeof JobTargetSchema>;
export type CompanyFact = v.InferOutput<typeof CompanyFactSchema>;
export type CompanyBriefing = v.InferOutput<typeof CompanyBriefingSchema>;
export type ApplicationOutput = v.InferOutput<typeof ApplicationOutputSchema>;
export type Application = v.InferOutput<typeof ApplicationSchema>;

export const APPLICATIONS_STORAGE_KEY = 'intro-applications-v1';

export function emptyJobTarget(partial?: Partial<JobTarget>): JobTarget {
	return {
		source: partial?.source ?? 'paste',
		url: partial?.url,
		rawText: partial?.rawText ?? '',
		companyName: partial?.companyName,
		jobTitle: partial?.jobTitle,
		location: partial?.location,
		keywords: partial?.keywords ?? []
	};
}

export function createApplication(partial: {
	job: JobTarget;
	outputs: ApplicationOutput[];
	profileId?: string;
	templateId?: string;
	letterTemplateId?: string;
	companyWebsite?: string;
	companyNotes?: string;
	companyFacts?: CompanyFact[];
}): Application {
	const now = new Date().toISOString();
	const label =
		[partial.job.companyName, partial.job.jobTitle].filter(Boolean).join(' · ') ||
		'Untitled application';
	return {
		id: cryptoRandomId(),
		createdAt: now,
		updatedAt: now,
		profileId: partial.profileId,
		templateId: partial.templateId,
		letterTemplateId: partial.letterTemplateId,
		label,
		job: partial.job,
		companyWebsite: partial.companyWebsite,
		companyNotes: partial.companyNotes,
		companyFacts: partial.companyFacts ?? [],
		outputs: partial.outputs.length ? partial.outputs : ['letter'],
		status: 'draft'
	};
}

export function approvedFacts(app: Application): CompanyFact[] {
	return app.companyFacts.filter((f) => f.status === 'approved');
}
