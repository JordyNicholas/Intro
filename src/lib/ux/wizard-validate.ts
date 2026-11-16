import {
	WIZARD_LOGIC_STEPS,
	toStepId,
	type GateFieldRef,
	type StepId
} from '$lib/job/wizard-state';

export const WIZARD_STEPS = WIZARD_LOGIC_STEPS;
export type WizardStepId = StepId;

export const WIZARD_FIELD = {
	jobUrl: 'wizard-field-job-url',
	jobPaste: 'wizard-field-job-paste',
	jobTitle: 'wizard-field-job-title',
	outputs: 'wizard-field-outputs',
	outputsError: 'wizard-field-outputs-error',
	companyNotes: 'wizard-field-company-notes',
	profile: 'wizard-gate-profile'
} as const;

export const WIZARD_STEP_HEADING = 'wizard-step-heading';

/** DOM id for a `Gate.fieldRef`. Outputs group is the fallback when a gate has none. */
export const GATE_FIELD_ID: Record<GateFieldRef, string> = {
	jobTitle: WIZARD_FIELD.jobTitle,
	jobText: WIZARD_FIELD.jobPaste,
	facts: WIZARD_FIELD.companyNotes,
	profile: WIZARD_FIELD.profile
};

export function idForGateField(ref: GateFieldRef | undefined): string {
	return ref ? GATE_FIELD_ID[ref] : WIZARD_FIELD.outputs;
}

/** Step that holds the control for a fieldRef, or null to stay put (profile link / outputs). */
export function stepForGateField(ref: GateFieldRef | undefined): StepId | null {
	if (ref === 'jobText') return 'job';
	if (ref === 'jobTitle' || ref === 'facts') return 'details';
	return null;
}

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
	if (typeof document === 'undefined') return;
	queueMicrotask(() => {
		const preferred = id ? document.getElementById(id) : null;
		const el =
			preferred instanceof HTMLElement ? preferred : document.getElementById(WIZARD_STEP_HEADING);
		if (el instanceof HTMLElement) el.focus();
	});
}
