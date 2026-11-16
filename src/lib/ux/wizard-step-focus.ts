import type { WizardStepId } from './wizard-validate';

/** Skip the hidden step heading on draft restore / first paint. */
export function shouldFocusWizardStepHeading(input: {
	previous: WizardStepId | undefined;
	next: WizardStepId;
	restoring: boolean;
}): boolean {
	if (input.restoring) return false;
	if (input.previous === undefined || input.previous === input.next) return false;
	return true;
}

/**
 * Delayed heading focus must not steal a field the user already moved into.
 * Only body (or no active element) and still-inside-the-old-step count as free to move.
 */
export function canMoveWizardStepFocus(
	active: unknown,
	oldStepRoot: { contains: (node: never) => boolean } | null,
	body: unknown = null
): boolean {
	if (!active || active === body) return true;
	if (
		oldStepRoot &&
		typeof oldStepRoot.contains === 'function' &&
		oldStepRoot.contains(active as never)
	) {
		return true;
	}
	return false;
}
