import { browser } from '$app/environment';
import * as v from 'valibot';
import {
	CompanyFactSchema,
	JobTargetSchema,
	ApplicationOutputSchema
} from '$lib/domain/application';

export const WIZARD_DRAFT_STORAGE_KEY = 'intro-application-wizard-v1';

export const WizardDraftSchema = v.object({
	step: v.picklist(['job', 'company', 'outputs']),
	jobUrl: v.string(),
	jobPaste: v.string(),
	jobTitle: v.optional(v.string()),
	companyWebsite: v.string(),
	companyNotes: v.string(),
	job: v.nullable(JobTargetSchema),
	facts: v.array(CompanyFactSchema),
	outputs: v.array(ApplicationOutputSchema),
	templateId: v.string(),
	letterTemplateId: v.optional(v.string()),
	/** Whole-application language for generate / briefing. */
	lang: v.optional(v.picklist(['en', 'pt'])),
	updatedAt: v.string()
});

export type WizardDraft = v.InferOutput<typeof WizardDraftSchema>;

export function emptyWizardDraft(
	templateId = 'harvard-college',
	letterTemplateId = 'harvard-mcs'
): WizardDraft {
	return {
		step: 'job',
		jobUrl: '',
		jobPaste: '',
		companyWebsite: '',
		companyNotes: '',
		job: null,
		facts: [],
		outputs: ['letter'],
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
		return v.parse(WizardDraftSchema, JSON.parse(raw));
	} catch {
		return null;
	}
}

export function saveWizardDraft(
	draft: Omit<WizardDraft, 'updatedAt'> & { updatedAt?: string }
): void {
	if (!browser) return;
	const payload: WizardDraft = {
		...draft,
		updatedAt: new Date().toISOString()
	};
	sessionStorage.setItem(WIZARD_DRAFT_STORAGE_KEY, JSON.stringify(payload));
}

export function clearWizardDraft(): void {
	if (!browser) return;
	sessionStorage.removeItem(WIZARD_DRAFT_STORAGE_KEY);
}
