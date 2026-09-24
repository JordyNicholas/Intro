import { loadStudioLang } from './studio-lang';
import { studioCopy } from './studio-copy';

/**
 * Confirm before actions that abandon in-progress work.
 * Convention: interruptible decisions ask once with a short, specific reason.
 * See docs/reference/ux-conventions.md
 */
export function confirmInterrupt(reason: string): boolean {
	if (typeof window === 'undefined') return true;
	const leave = studioCopy(loadStudioLang()).leaveProgress;
	return window.confirm(`${reason}\n\n${leave}`);
}

/** True when the new-application wizard has recoverable progress. */
export function wizardHasProgress(draft: {
	step: string;
	jobUrl?: string;
	jobPaste?: string;
	job?: unknown;
	facts?: unknown[];
	companyWebsite?: string;
	companyNotes?: string;
}): boolean {
	if (draft.step !== 'job') return true;
	if (draft.job) return true;
	if ((draft.facts?.length ?? 0) > 0) return true;
	if (draft.jobUrl?.trim() || (draft.jobPaste?.trim().length ?? 0) >= 40) return true;
	if (draft.companyWebsite?.trim() || draft.companyNotes?.trim()) return true;
	return false;
}
