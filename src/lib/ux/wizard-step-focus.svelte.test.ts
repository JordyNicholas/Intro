import { describe, expect, it } from 'vitest';
import { canMoveWizardStepFocus } from './wizard-step-focus';

describe('canMoveWizardStepFocus (real DOM)', () => {
	it('allows a move when the focused button is disabled during busy', () => {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.textContent = 'Next';
		document.body.append(btn);
		btn.focus();
		expect(document.activeElement).toBe(btn);
		btn.disabled = true;
		expect(canMoveWizardStepFocus(btn, null, document.body)).toBe(true);
		expect(canMoveWizardStepFocus(document.activeElement, null, document.body)).toBe(true);
		btn.remove();
	});
});
