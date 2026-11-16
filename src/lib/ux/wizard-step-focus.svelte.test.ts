import { describe, expect, it } from 'vitest';
import { canMoveWizardStepFocus } from './wizard-step-focus';

describe('canMoveWizardStepFocus (real DOM)', () => {
	it('allows a move when the focused button is disabled during busy inside the old step', () => {
		const oldPane = document.createElement('div');
		const currentPane = document.createElement('div');
		const oldBtn = document.createElement('button');
		oldBtn.type = 'button';
		oldBtn.textContent = 'Next';
		oldPane.append(oldBtn);
		const currentBtn = document.createElement('button');
		currentBtn.type = 'button';
		currentBtn.textContent = 'Next';
		currentBtn.disabled = true;
		currentPane.append(currentBtn);
		const outsider = document.createElement('button');
		outsider.type = 'button';
		outsider.textContent = 'Elsewhere';
		outsider.disabled = true;
		document.body.append(oldPane, currentPane, outsider);
		try {
			oldBtn.focus();
			expect(document.activeElement).toBe(oldBtn);
			oldBtn.disabled = true;
			expect(canMoveWizardStepFocus(oldBtn, oldPane, document.body)).toBe(true);
			expect(canMoveWizardStepFocus(document.activeElement, oldPane, document.body)).toBe(true);
			expect(canMoveWizardStepFocus(outsider, oldPane, document.body)).toBe(false);
			expect(canMoveWizardStepFocus(currentBtn, oldPane, document.body)).toBe(false);
		} finally {
			oldPane.remove();
			currentPane.remove();
			outsider.remove();
		}
	});

	it('does not treat a disabled control in the current pane as free to move', () => {
		const oldPane = document.createElement('div');
		const currentPane = document.createElement('div');
		const currentBtn = document.createElement('button');
		currentBtn.type = 'button';
		currentBtn.textContent = 'Next';
		currentBtn.disabled = true;
		currentPane.append(currentBtn);
		document.body.append(oldPane, currentPane);
		try {
			expect(canMoveWizardStepFocus(currentBtn, oldPane, document.body)).toBe(false);
		} finally {
			oldPane.remove();
			currentPane.remove();
		}
	});
});
