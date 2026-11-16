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
 * Remembers that restore was on, so a same-flush `step` + `restoring=false`
 * still skips heading focus (Svelte 5 batches applyDraft and hydrated=true).
 */
export function createRestoreLatch() {
	let latched = false;
	return {
		note(restoring: boolean) {
			if (restoring) latched = true;
		},
		consume(restoring: boolean): boolean {
			const blocked = restoring || latched;
			if (!restoring) latched = false;
			return blocked;
		}
	};
}

type StepRoot = { contains: (node: never) => boolean } | null;

function inStepContainer(active: unknown, root: StepRoot): boolean {
	return Boolean(root && typeof root.contains === 'function' && root.contains(active as never));
}

/**
 * Delayed heading focus must not steal a field the user already moved into.
 * Body (or no active element) and the departing step are free to move.
 */
export function canMoveWizardStepFocus(
	active: unknown,
	oldStepRoot: StepRoot,
	body: unknown = null
): boolean {
	if (!active || active === body) return true;
	return inStepContainer(active, oldStepRoot);
}
