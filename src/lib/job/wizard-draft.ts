import { browser } from '$app/environment';
import * as v from 'valibot';
import {
	CompanyFactSchema,
	JobTargetSchema,
	ApplicationOutputSchema,
	type CompanyFact,
	type JobTarget
} from '$lib/domain/application';
import { toStepId } from './wizard-state';
import { JobIngestOutcomeSchema } from './ingest-outcome';

export const WIZARD_DRAFT_STORAGE_KEY = 'intro-application-wizard-v1';

export const WIZARD_DRAFT_VERSION = 2 as const;

/**
 * Single source for the Fit card. `ApplicationWizard` imports this constant
 * (no separate `fitEnabled` prop). The new-application page always runs
 * {@link normalizeWizardDraftFit} in `applyDraft` / `create` so a raw dump
 * `fit` never reaches `createApplication`.
 */
export const FIT_CARD_SELECTABLE = true;

/**
 * Draft.fit follows the real checkbox. `parseWizardDraft` / `saveWizardDraft`
 * and the new-application page all run this so a restored `fit: true` cannot
 * reach `createApplication` as `fit.enabled` while the card is off.
 */
export function normalizeWizardDraftFit(
	fit: boolean | undefined,
	cardSelectable: boolean = FIT_CARD_SELECTABLE
): boolean {
	return Boolean(cardSelectable && fit);
}

const WizardStepSchema = v.picklist(['job', 'outputs', 'details']);

export const WizardDraftSchema = v.object({
	draftVersion: v.literal(WIZARD_DRAFT_VERSION),
	step: WizardStepSchema,
	jobUrl: v.string(),
	jobPaste: v.string(),
	jobTitle: v.optional(v.string()),
	companyWebsite: v.string(),
	companyNotes: v.string(),
	job: v.nullable(JobTargetSchema),
	jobImport: v.fallback(v.optional(JobIngestOutcomeSchema), undefined),
	facts: v.array(CompanyFactSchema),
	/** CV / letter only. Empty means nothing chosen. Fit lives in `fit`. */
	outputs: v.array(ApplicationOutputSchema),
	fit: v.optional(v.boolean(), false),
	templateId: v.optional(v.string()),
	letterTemplateId: v.optional(v.string()),
	/** Whole-application language for generate / briefing. */
	lang: v.optional(v.picklist(['en', 'pt'])),
	updatedAt: v.string()
});

export type WizardDraft = v.InferOutput<typeof WizardDraftSchema>;

function asString(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

function asOptionalString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	return value;
}

function parseLegacyJob(value: unknown): JobTarget | null {
	if (value == null) return null;
	const parsed = v.safeParse(JobTargetSchema, value);
	return parsed.success ? parsed.output : null;
}

function parseLegacyFacts(value: unknown): CompanyFact[] {
	if (!Array.isArray(value)) return [];
	const facts: CompanyFact[] = [];
	for (const item of value) {
		const parsed = v.safeParse(CompanyFactSchema, item);
		if (parsed.success) facts.push(parsed.output);
	}
	return facts;
}

function withLogicStep(raw: Record<string, unknown>): Record<string, unknown> {
	return {
		...raw,
		step: toStepId(typeof raw.step === 'string' ? raw.step : undefined)
	};
}

function migrateLegacyDraft(raw: Record<string, unknown>): WizardDraft {
	const lang = raw.lang === 'en' || raw.lang === 'pt' ? raw.lang : undefined;
	return {
		draftVersion: WIZARD_DRAFT_VERSION,
		step: toStepId(typeof raw.step === 'string' ? raw.step : undefined),
		jobUrl: asString(raw.jobUrl),
		jobPaste: asString(raw.jobPaste),
		jobTitle: asOptionalString(raw.jobTitle),
		companyWebsite: asString(raw.companyWebsite),
		companyNotes: asString(raw.companyNotes),
		job: parseLegacyJob(raw.job),
		facts: parseLegacyFacts(raw.facts),
		outputs: [],
		fit: false,
		templateId: asOptionalString(raw.templateId),
		letterTemplateId: asOptionalString(raw.letterTemplateId),
		lang,
		updatedAt: asString(raw.updatedAt) || new Date().toISOString()
	};
}

/**
 * Parse a session dump. Invalid JSON is handled by the caller.
 * Any object without `draftVersion: 2` (including factory `outputs: ['letter']`)
 * becomes “not chosen”, preserving job/company fields. v2 dumps are kept.
 * Stored `company` is mapped through `toStepId` onto `details`.
 */
export function parseWizardDraft(data: unknown): WizardDraft | null {
	if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
	const raw = data as Record<string, unknown>;
	if (raw.draftVersion === WIZARD_DRAFT_VERSION) {
		const parsed = v.safeParse(WizardDraftSchema, withLogicStep(raw));
		if (!parsed.success) return null;
		return { ...parsed.output, fit: normalizeWizardDraftFit(parsed.output.fit) };
	}
	return migrateLegacyDraft(raw);
}

export function parseWizardDraftJson(raw: string): WizardDraft | null {
	try {
		return parseWizardDraft(JSON.parse(raw) as unknown);
	} catch {
		return null;
	}
}

export function emptyWizardDraft(templateId?: string, letterTemplateId?: string): WizardDraft {
	return {
		draftVersion: WIZARD_DRAFT_VERSION,
		step: 'job',
		jobUrl: '',
		jobPaste: '',
		companyWebsite: '',
		companyNotes: '',
		job: null,
		facts: [],
		outputs: [],
		fit: false,
		templateId,
		letterTemplateId,
		lang: 'en',
		updatedAt: new Date().toISOString()
	};
}

export function loadWizardDraft(): WizardDraft | null {
	if (!browser) return null;
	try {
		const raw = sessionStorage.getItem(WIZARD_DRAFT_STORAGE_KEY);
		if (!raw) return null;
		return parseWizardDraftJson(raw);
	} catch {
		return null;
	}
}

export function saveWizardDraft(
	draft: Omit<WizardDraft, 'updatedAt' | 'draftVersion' | 'fit'> & {
		draftVersion?: 2;
		fit?: boolean;
		updatedAt?: string;
	}
): void {
	if (!browser) return;
	const payload: WizardDraft = {
		...draft,
		draftVersion: WIZARD_DRAFT_VERSION,
		step: toStepId(draft.step),
		fit: normalizeWizardDraftFit(draft.fit ?? false),
		outputs: draft.outputs,
		updatedAt: new Date().toISOString()
	};
	sessionStorage.setItem(WIZARD_DRAFT_STORAGE_KEY, JSON.stringify(payload));
}

export function clearWizardDraft(): void {
	if (!browser) return;
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
}
