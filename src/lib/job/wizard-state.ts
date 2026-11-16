/**
 * E-4.13-1 — pure wizard step/gate contract (no DOM).
 * UI step chrome is U-F3-6. Company never produces a gate.
 *
 * `review_pending` is reserved for E-F3a (pending company-fact review).
 * The v2 draft has no pending-review signal, so `gates()` never emits it.
 */
import type { Profile } from '$lib/domain/profile';
import type { WizardDraft } from './wizard-draft';

export type StepId = 'job' | 'outputs' | 'details';

export const WIZARD_LOGIC_STEPS: readonly StepId[] = ['job', 'outputs', 'details'];

export type SelectedOutputId = 'cv' | 'letter' | 'fit';

export type SelectedOutputs = {
	cv: boolean;
	letter: boolean;
	fit: boolean;
	none: boolean;
	ids: SelectedOutputId[];
};

export type VisibleSteps = {
	ids: StepId[];
	total: number | null;
	hidden: StepId[];
};

export type StepPosition = {
	id: StepId;
	/** 1-based index into `ids`. */
	index: number;
	total: number | null;
	totalKnown: boolean;
};

export type GateCode = 'no_output_selected' | 'missing_job_title' | 'review_pending';

export type GateOutput = 'cv' | 'letter' | 'fit' | 'all';

export type GateFieldRef = 'jobTitle' | 'jobText' | 'facts' | 'profile';

export type Gate = {
	code: GateCode | 'jd_empty' | 'profile_empty';
	output: GateOutput;
	blocking: boolean;
	fieldRef?: GateFieldRef;
};

/** Map persisted UI step ids (`company`) onto the stable logic ids. */
export function toStepId(step: string | undefined): StepId {
	if (step === 'outputs') return 'outputs';
	if (step === 'details' || step === 'company') return 'details';
	return 'job';
}

export function selectedOutputs(draft: Pick<WizardDraft, 'outputs' | 'fit'>): SelectedOutputs {
	const cv = draft.outputs.includes('cv');
	const letter = draft.outputs.includes('letter');
	const fit = Boolean(draft.fit);
	const ids: SelectedOutputId[] = [];
	if (cv) ids.push('cv');
	if (letter) ids.push('letter');
	if (fit) ids.push('fit');
	return { cv, letter, fit, none: ids.length === 0, ids };
}

function hasDetailsData(draft: WizardDraft): boolean {
	if (draft.companyWebsite.trim()) return true;
	if (draft.companyNotes.trim()) return true;
	if (draft.facts.length > 0) return true;
	if (draft.templateId?.trim()) return true;
	if (draft.letterTemplateId?.trim()) return true;
	return false;
}

/**
 * Visible wizard steps from the output selection.
 * Hidden steps keep their stored data — this function never mutates the draft.
 */
export function visibleSteps(draft: WizardDraft): VisibleSteps {
	const selected = selectedOutputs(draft);
	const showDetails = selected.cv || selected.letter;
	const ids: StepId[] = showDetails ? ['job', 'outputs', 'details'] : ['job', 'outputs'];
	const total = selected.none ? null : ids.length;
	const hidden: StepId[] = [];
	if (!showDetails && hasDetailsData(draft)) hidden.push('details');
	return { ids, total, hidden };
}

/**
 * Position of `currentId` among visible steps.
 * Unknown ids fall back to the last visible step (or `job` if `ids` is empty).
 */
export function stepPosition(
	steps: Pick<VisibleSteps, 'ids' | 'total'>,
	currentId: StepId
): StepPosition {
	const ids = steps.ids;
	const fallback: StepId = ids[ids.length - 1] ?? 'job';
	const id = ids.includes(currentId) ? currentId : fallback;
	const found = ids.indexOf(id);
	return {
		id,
		index: found >= 0 ? found + 1 : 1,
		total: steps.total,
		totalKnown: steps.total != null
	};
}

function jobTextOf(draft: WizardDraft): string {
	const fromJob = draft.job?.rawText?.trim() ?? '';
	if (fromJob) return fromJob;
	return draft.jobPaste.trim();
}

function jobTitleOf(draft: WizardDraft): string {
	return (draft.jobTitle ?? draft.job?.jobTitle ?? '').trim();
}

function itemHasText(value: string | undefined): boolean {
	return Boolean(value?.trim());
}

function experienceHasEvidence(
	items: readonly { title?: string; company?: string; bullets?: readonly string[] }[] | undefined
): boolean {
	if (!items?.length) return false;
	return items.some(
		(item) =>
			itemHasText(item.title) ||
			itemHasText(item.company) ||
			(item.bullets?.some((bullet) => itemHasText(bullet)) ?? false)
	);
}

function educationHasEvidence(
	items: readonly { school?: string; degree?: string; details?: readonly string[] }[] | undefined
): boolean {
	if (!items?.length) return false;
	return items.some(
		(item) =>
			itemHasText(item.school) ||
			itemHasText(item.degree) ||
			(item.details?.some((detail) => itemHasText(detail)) ?? false)
	);
}

/** True when the profile has any evidence item (not identity-only). */
export function profileHasEvidence(profile: Profile | null | undefined): boolean {
	if (!profile) return false;
	if (itemHasText(profile.summary)) return true;
	if (experienceHasEvidence(profile.experience)) return true;
	if (experienceHasEvidence(profile.leadership)) return true;
	if (educationHasEvidence(profile.education)) return true;
	if (profile.skills.some((item) => itemHasText(item))) return true;
	if (profile.languages.some((item) => itemHasText(item))) return true;
	if (profile.certifications?.some((item) => itemHasText(item))) return true;
	return false;
}

export function gates(draft: WizardDraft, profile: Profile | null | undefined): Gate[] {
	const selected = selectedOutputs(draft);
	if (selected.none) {
		return [{ code: 'no_output_selected', output: 'all', blocking: true }];
	}

	const result: Gate[] = [];
	const jdEmpty = !jobTextOf(draft);
	const missingTitle = !jobTitleOf(draft);
	const profileEmpty = !profileHasEvidence(profile);

	const emitJd = (output: Extract<GateOutput, 'cv' | 'letter' | 'fit'>, blocking: boolean) => {
		if (!jdEmpty) return;
		result.push({ code: 'jd_empty', output, blocking, fieldRef: 'jobText' });
	};

	if (selected.fit) emitJd('fit', true);
	if (selected.cv) emitJd('cv', false);
	if (selected.letter) {
		emitJd('letter', false);
		if (missingTitle) {
			result.push({
				code: 'missing_job_title',
				output: 'letter',
				blocking: true,
				fieldRef: 'jobTitle'
			});
		}
	}

	if (profileEmpty) {
		result.push({ code: 'profile_empty', output: 'all', blocking: true, fieldRef: 'profile' });
	}

	return result;
}
