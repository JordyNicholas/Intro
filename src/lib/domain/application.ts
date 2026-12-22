import * as v from 'valibot';
import { StoredLetterProofIntentSchema } from './letter-proof-intent';
import { CvDraftLayoutSchema, LetterDraftLayoutSchema } from './draft-layout';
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

export const ApplicationLangSchema = v.picklist(['en', 'pt']);
export type ApplicationLang = v.InferOutput<typeof ApplicationLangSchema>;

/** Intermediate company context for tailoring. */
export const CompanyBriefingSchema = v.object({
	summary: v.string(),
	themes: v.array(v.string()),
	/** Approved company fact IDs selected for an assisted briefing; absent on older records. */
	sourceFactIds: v.optional(v.array(v.string())),
	/** Opaque identity for the inputs of a verified assisted selection. */
	sourceFingerprint: v.optional(v.string()),
	toneNotes: v.optional(v.string()),
	via: v.optional(v.picklist(['deterministic', 'llm'])),
	updatedAt: v.optional(v.string()),
	/** Language the briefing was written in — must match Application.lang to reuse. */
	lang: v.optional(ApplicationLangSchema)
});

export const ApplicationOutputSchema = v.picklist(['cv', 'letter']);

/**
 * Fit-map flag on a persisted application. The map payload is never stored —
 * only whether the user selected it and when the last successful calc ran.
 * Unchecking sets `enabled: false` and keeps `completedAt`.
 * "Mapa pronto" ⇔ `enabled && completedAt`.
 */
export const ApplicationFitSchema = v.object({
	enabled: v.boolean(),
	/** ISO 8601 UTC of the last successful fit-map calculation. */
	completedAt: v.optional(v.string())
});

export type ApplicationFit = v.InferOutput<typeof ApplicationFitSchema>;

const FitDispositionSchema = v.picklist(['supported', 'partial', 'gap']);
export const FitReviewDecisionSchema = v.object({
	fingerprint: v.string(),
	disposition: FitDispositionSchema,
	note: v.optional(v.pipe(v.string(), v.maxLength(500)))
});
export const FIT_REVIEW_KEYWORD_MAX = 12;
export const JOBSPEC_MUST_HAVE_MAX = 15;
export const ApplicationFitReviewSchema = v.object({
	decisions: v.pipe(
		v.array(FitReviewDecisionSchema),
		v.maxLength(JOBSPEC_MUST_HAVE_MAX + FIT_REVIEW_KEYWORD_MAX)
	),
	completedFingerprint: v.optional(v.string())
});
export type FitReviewDecision = v.InferOutput<typeof FitReviewDecisionSchema>;
export type ApplicationFitReview = v.InferOutput<typeof ApplicationFitReviewSchema>;

/** Same code as the wizard `no_output_selected` gate. */
export const NO_OUTPUT_SELECTED = 'no_output_selected' as const;

/** Edit caps from `ux/jobspec-ui`. Extract (`buildJobSpec`) stays tighter. */
export const JOBSPEC_KEYWORD_MAX = 30;
export const JOBSPEC_KEYWORD_CHARS = 60;
export const JOBSPEC_MUST_HAVE_CHARS = 120;
export const JOBSPEC_EXCERPT_CHARS = 2000;

function uniqueTrimmed(items: readonly string[], maxCount: number, maxChars: number): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of items) {
		const trimmed = item.trim().slice(0, maxChars);
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(trimmed);
		if (out.length >= maxCount) break;
	}
	return out;
}

export function normalizeKeywords(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_KEYWORD_MAX, JOBSPEC_KEYWORD_CHARS);
}

export function normalizeMustHave(items: readonly string[]): string[] {
	return uniqueTrimmed(items, JOBSPEC_MUST_HAVE_MAX, JOBSPEC_MUST_HAVE_CHARS);
}

export function normalizeExcerpt(value: string): string {
	return value.slice(0, JOBSPEC_EXCERPT_CHARS);
}

export type ApplicationJobSpec = {
	keywords: string[];
	mustHave: string[];
	excerpt: string;
	edited: boolean;
	sourceHash: string;
	derivationVersion?: number;
};

export function normalizeApplicationJobSpec(spec: {
	keywords: readonly string[];
	mustHave: readonly string[];
	excerpt: string;
	edited: boolean;
	sourceHash: string;
	derivationVersion?: number;
}): ApplicationJobSpec {
	return {
		keywords: normalizeKeywords(spec.keywords),
		mustHave: normalizeMustHave(spec.mustHave),
		excerpt: normalizeExcerpt(spec.excerpt),
		edited: spec.edited,
		sourceHash: spec.sourceHash,
		...(spec.derivationVersion === undefined ? {} : { derivationVersion: spec.derivationVersion })
	};
}

/** True when a write would clip keywords, mustHave, or excerpt to the edit caps. */
export function applicationJobSpecExceedsCaps(spec: {
	keywords: readonly string[];
	mustHave: readonly string[];
	excerpt: string;
}): boolean {
	const keywords = spec.keywords.map((item) => item.trim()).filter(Boolean);
	const mustHave = spec.mustHave.map((item) => item.trim()).filter(Boolean);
	if (keywords.length > JOBSPEC_KEYWORD_MAX) return true;
	if (mustHave.length > JOBSPEC_MUST_HAVE_MAX) return true;
	if (keywords.some((item) => item.length > JOBSPEC_KEYWORD_CHARS)) return true;
	if (mustHave.some((item) => item.length > JOBSPEC_MUST_HAVE_CHARS)) return true;
	return spec.excerpt.length > JOBSPEC_EXCERPT_CHARS;
}

/**
 * Persisted posting requirements (vocabulary, never candidate claims).
 * Content contract matches docs JobSpec: keywords / mustHave / excerpt.
 * `edited` + `sourceHash` (FNV-1a of `job.rawText`) let the desk keep user
 * edits and detect a stale posting — same shape as `ux/jobspec-ui`.
 * Structurally invalid input (e.g. `keywords: null`) fails parse; over-limit
 * lists and strings are normalized to the edit caps so every write path
 * respects them. Callers that expose `status.warnings` should emit `truncated`
 * when {@link applicationJobSpecExceedsCaps} is true rather than clipping silently.
 */
export const ApplicationJobSpecInputSchema = v.object({
	keywords: v.array(v.string()),
	mustHave: v.array(v.string()),
	excerpt: v.string(),
	edited: v.boolean(),
	sourceHash: v.string(),
	derivationVersion: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1)))
});

export const ApplicationJobSpecSchema = v.pipe(
	ApplicationJobSpecInputSchema,
	v.transform((spec): ApplicationJobSpec => normalizeApplicationJobSpec(spec))
);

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
	jobSpec: v.optional(ApplicationJobSpecSchema),
	outputs: v.array(ApplicationOutputSchema),
	/**
	 * Optional — missing on N-1 dumps. `v.object` strips unknown keys such as a
	 * map payload, so old clients keep reading new records.
	 */
	fit: v.optional(ApplicationFitSchema),
	fitReview: v.fallback(v.optional(ApplicationFitReviewSchema), undefined),
	letterProofIntent: StoredLetterProofIntentSchema,
	status: v.picklist(['draft', 'ready_to_generate', 'generated']),
	/**
	 * Whole-application language — drives briefing, CV, letter, and revise.
	 * Prefer this over legacy cvLang / letterLang.
	 */
	lang: v.optional(ApplicationLangSchema),
	cvHtml: v.optional(v.string()),
	cvDraftLayout: v.fallback(v.optional(CvDraftLayoutSchema), undefined),
	/** @deprecated Prefer `lang`. Kept for stored apps from before whole-process language. */
	cvLang: v.optional(ApplicationLangSchema),
	letterHtml: v.optional(v.string()),
	letterDraftLayout: v.fallback(v.optional(LetterDraftLayoutSchema), undefined),
	/** @deprecated Prefer `lang`. Kept for stored apps from before whole-process language. */
	letterLang: v.optional(ApplicationLangSchema),
	letterVia: v.optional(v.picklist(['deterministic', 'llm']))
});

export type JobTarget = v.InferOutput<typeof JobTargetSchema>;
export type CompanyFact = v.InferOutput<typeof CompanyFactSchema>;
export type CompanyBriefing = v.InferOutput<typeof CompanyBriefingSchema>;
export type ApplicationOutput = v.InferOutput<typeof ApplicationOutputSchema>;
export type Application = v.InferOutput<typeof ApplicationSchema>;

export const APPLICATIONS_STORAGE_KEY = 'intro-applications-v1';

export type SelectedApplicationOutputs = {
	cv: boolean;
	letter: boolean;
	fit: boolean;
	none: boolean;
};

/** Document + fit flags for a persisted application. */
export function selectedOutputs(
	app: Pick<Application, 'outputs' | 'fit'>
): SelectedApplicationOutputs {
	const cv = app.outputs.includes('cv');
	const letter = app.outputs.includes('letter');
	const fit = Boolean(app.fit?.enabled);
	return { cv, letter, fit, none: !cv && !letter && !fit };
}

/** True when the user still wants a map and a successful calc has a timestamp. */
export function isFitMapReady(app: Pick<Application, 'fit'>): boolean {
	return Boolean(app.fit?.enabled && app.fit.completedAt);
}

/**
 * Toggle the fit-map flag. Unchecking keeps `completedAt` so a later re-check
 * can still show "mapa pronto" until a new calc runs.
 */
export function setFitEnabled(app: Application, enabled: boolean): Application {
	return {
		...app,
		fit: app.fit?.completedAt ? { enabled, completedAt: app.fit.completedAt } : { enabled }
	};
}

export function markFitCompleted(
	app: Application,
	completedAt: string = new Date().toISOString()
): Application {
	return {
		...app,
		fit: { enabled: true, completedAt }
	};
}

/** Drop empty fragments so a fit-only application does not render a leading " · ". */
export function joinApplicationMeta(parts: readonly (string | null | undefined)[]): string {
	return parts
		.map((part) => part?.trim() ?? '')
		.filter(Boolean)
		.join(' · ');
}

/**
 * Parse one stored application. An invalid `fit` object is dropped so the rest
 * of the record still loads (QA backlog: do not discard the whole dump).
 */
export function parseApplicationRecord(raw: unknown): Application | null {
	const result = v.safeParse(ApplicationSchema, raw);
	if (result.success) return result.output;
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	if (!('fit' in raw)) return null;
	const rest = { ...(raw as Record<string, unknown>) };
	delete rest.fit;
	const retry = v.safeParse(ApplicationSchema, rest);
	return retry.success ? retry.output : null;
}

export function parseApplicationRecords(raw: unknown): Application[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((item) => {
		const app = parseApplicationRecord(item);
		return app ? [app] : [];
	});
}

/** Resolve the single language for this application (legacy dual-lang fallback). */
export function resolveApplicationLang(
	app: Pick<Application, 'lang' | 'cvLang' | 'letterLang'>,
	fallback: ApplicationLang = 'en'
): ApplicationLang {
	if (app.lang === 'en' || app.lang === 'pt') return app.lang;
	if (app.cvLang === 'en' || app.cvLang === 'pt') return app.cvLang;
	if (app.letterLang === 'en' || app.letterLang === 'pt') return app.letterLang;
	return fallback;
}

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
	jobSpec?: ApplicationJobSpec;
	lang?: ApplicationLang;
	/** Wizard draft flag. Empty `outputs` is allowed only when this is true. */
	fit?: boolean;
}): Application {
	if (partial.outputs.length === 0 && partial.fit !== true) {
		throw Object.assign(new Error('Choose at least one output.'), {
			code: NO_OUTPUT_SELECTED
		});
	}
	const now = new Date().toISOString();
	const label =
		[partial.job.companyName, partial.job.jobTitle].filter(Boolean).join(' · ') ||
		'Untitled application';
	const lang = partial.lang === 'pt' ? 'pt' : partial.lang === 'en' ? 'en' : undefined;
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
		jobSpec: partial.jobSpec ? normalizeApplicationJobSpec(partial.jobSpec) : undefined,
		outputs: partial.outputs,
		fit: partial.fit === true ? { enabled: true } : undefined,
		status: 'draft',
		lang,
		// Mirror for older readers until fully migrated
		cvLang: lang,
		letterLang: lang
	};
}

export function approvedFacts(app: Application): CompanyFact[] {
	return app.companyFacts.filter((f) => f.status === 'approved');
}
