import { WIZARD_LOGIC_STEPS, toStepId, type StepId } from '$lib/job/wizard-state';

export const WIZARD_STEPS = WIZARD_LOGIC_STEPS;
export type WizardStepId = StepId;

export const WIZARD_FIELD = {
	jobUrl: 'wizard-field-job-url',
	jobPaste: 'wizard-field-job-paste',
	jobTitle: 'wizard-field-job-title',
	outputs: 'wizard-field-outputs',
	outputsError: 'wizard-field-outputs-error'
} as const;

export const JOB_PASTE_MIN = 40;

export function stepIndex(step: WizardStepId | string): number {
	const index = WIZARD_STEPS.indexOf(toStepId(step));
	return index < 0 ? 0 : index;
}

/** First control that can complete the job-source requirement. */
export function firstJobPendingId(jobUrl: string, jobPaste: string): string | null {
	if (jobUrl.trim() || jobPaste.trim().length >= JOB_PASTE_MIN) return null;
	return WIZARD_FIELD.jobUrl;
}

export function focusWizardPending(id: string | null): void {
	if (!id || typeof document === 'undefined') return;
	queueMicrotask(() => {
		const el = document.getElementById(id);
		if (el instanceof HTMLElement) el.focus();
	});
}
