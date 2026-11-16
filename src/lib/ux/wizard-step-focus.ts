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

function isDisabledControl(active: unknown): boolean {
	if (typeof active !== 'object' || active === null) return false;
	const el = active as {
		disabled?: boolean;
		getAttribute?: (name: string) => string | null;
	};
	if (el.disabled === true) return true;
	if (el.getAttribute?.('aria-disabled') === 'true') return true;
	return false;
}

/**
 * Delayed heading focus must not steal a field the user already moved into.
 * Only body (or no active element), a disabled busy control, and still-inside-the-old-step
 * count as free to move.
 */
export function canMoveWizardStepFocus(
	active: unknown,
	oldStepRoot: { contains: (node: never) => boolean } | null,
	body: unknown = null
): boolean {
	if (!active || active === body) return true;
	if (isDisabledControl(active)) return true;
	if (
		oldStepRoot &&
		typeof oldStepRoot.contains === 'function' &&
		oldStepRoot.contains(active as never)
	) {
		return true;
	}
	return false;
}
