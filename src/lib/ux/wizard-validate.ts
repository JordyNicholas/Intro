export const WIZARD_STEPS = ['job', 'company', 'outputs'] as const;
export type WizardStepId = (typeof WIZARD_STEPS)[number];

export const WIZARD_FIELD = {
	jobUrl: 'wizard-field-job-url',
	jobPaste: 'wizard-field-job-paste',
	jobTitle: 'wizard-field-job-title',
	outputs: 'wizard-field-outputs',
	outputsError: 'wizard-field-outputs-error'
} as const;

export const JOB_PASTE_MIN = 40;

export function stepIndex(step: WizardStepId): number {
	return WIZARD_STEPS.indexOf(step);
}

/** First control that can complete the job-source requirement. */
export function firstJobPendingId(jobUrl: string, jobPaste: string): string | null {
	if (jobUrl.trim() || jobPaste.trim().length >= JOB_PASTE_MIN) return null;
	return WIZARD_FIELD.jobUrl;
}

export function firstOutputsPendingId(outputs: readonly string[]): string | null {
	return outputs.length > 0 ? null : WIZARD_FIELD.outputs;
}

export function focusWizardPending(id: string | null): void {
	if (!id || typeof document === 'undefined') return;
	queueMicrotask(() => {
		const el = document.getElementById(id);
		if (el instanceof HTMLElement) el.focus();
	});
}
