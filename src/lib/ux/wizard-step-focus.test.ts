import { describe, expect, it } from 'vitest';
import {
	canMoveWizardStepFocus,
	createRestoreLatch,
	shouldFocusWizardStepHeading
} from './wizard-step-focus';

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

	it('allows a move when the focused control is disabled during busy inside the step', () => {
		const body = { id: 'body' };
		const btn = { disabled: true };
		const step = { contains: (node: unknown) => node === btn };
		expect(canMoveWizardStepFocus(btn, step, body)).toBe(true);
		expect(canMoveWizardStepFocus(btn, null, body, step)).toBe(true);
	});

	it('does not treat a disabled control outside the step as free to move', () => {
		const body = { id: 'body' };
		const outside = { disabled: true };
		const step = { contains: () => false };
		expect(canMoveWizardStepFocus(outside, step, body)).toBe(false);
		expect(canMoveWizardStepFocus(outside, null, body)).toBe(false);
		expect(canMoveWizardStepFocus(outside, step, body, step)).toBe(false);
	});
});

describe('createRestoreLatch', () => {
	it('keeps restore blocking when step and restoring=false land in the same flush', () => {
		const latch = createRestoreLatch();
		latch.note(true);
		expect(latch.consume(true)).toBe(true);
		latch.note(false);
		expect(latch.consume(false)).toBe(true);
		latch.note(false);
		expect(latch.consume(false)).toBe(false);
	});
});
