import { describe, expect, it } from 'vitest';
import { canMoveWizardStepFocus, shouldFocusWizardStepHeading } from './wizard-step-focus';

describe('shouldFocusWizardStepHeading', () => {
	it('ignores the first step change coming from draft restore', () => {
		expect(
			shouldFocusWizardStepHeading({ previous: undefined, next: 'job', restoring: true })
		).toBe(false);
		expect(
			shouldFocusWizardStepHeading({ previous: 'job', next: 'company', restoring: true })
		).toBe(false);
		expect(
			shouldFocusWizardStepHeading({ previous: 'job', next: 'company', restoring: false })
		).toBe(true);
		expect(
			shouldFocusWizardStepHeading({ previous: 'company', next: 'company', restoring: false })
		).toBe(false);
		expect(
			shouldFocusWizardStepHeading({ previous: undefined, next: 'company', restoring: false })
		).toBe(false);
	});
});

describe('canMoveWizardStepFocus', () => {
	it('allows a move from body or the old step, not from a field the user is in', () => {
		const body = { id: 'body' };
		const field = { id: 'field' };
		const oldStep = { contains: (node: unknown) => node === field };
		const other = { id: 'other' };

		expect(canMoveWizardStepFocus(null, oldStep, body)).toBe(true);
		expect(canMoveWizardStepFocus(body, oldStep, body)).toBe(true);
		expect(canMoveWizardStepFocus(field, oldStep, body)).toBe(true);
		expect(canMoveWizardStepFocus(other, oldStep, body)).toBe(false);
		expect(canMoveWizardStepFocus(other, null, body)).toBe(false);
	});
});
