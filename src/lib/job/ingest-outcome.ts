import * as v from 'valibot';

export const JobIngestOutcomeSchema = v.object({
	source: v.picklist(['url', 'paste', 'paste_fallback', 'url_title']),
	assistance: v.picklist(['off', 'fallback', 'llm', 'needs_description']),
	fetchFailure: v.optional(v.string()),
	locationConflict: v.optional(v.boolean())
});

export type JobIngestOutcome = v.InferOutput<typeof JobIngestOutcomeSchema>;
