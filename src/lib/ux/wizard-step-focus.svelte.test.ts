import { describe, expect, it } from 'vitest';
import { canMoveWizardStepFocus } from './wizard-step-focus';

describe('canMoveWizardStepFocus (real DOM)', () => {
	it('allows a move when the focused button is disabled during busy inside the step', () => {
		const pane = document.createElement('div');
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.textContent = 'Next';
		pane.append(btn);
		const outsider = document.createElement('button');
		outsider.type = 'button';
		outsider.textContent = 'Elsewhere';
		outsider.disabled = true;
		document.body.append(pane, outsider);
		try {
			btn.focus();
			expect(document.activeElement).toBe(btn);
			btn.disabled = true;
			expect(canMoveWizardStepFocus(btn, pane, document.body)).toBe(true);
			expect(canMoveWizardStepFocus(document.activeElement, pane, document.body)).toBe(true);
			expect(canMoveWizardStepFocus(outsider, pane, document.body)).toBe(false);
		} finally {
			pane.remove();
			outsider.remove();
		}
	});
});
