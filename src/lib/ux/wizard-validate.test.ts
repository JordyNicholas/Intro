import { describe, expect, it } from 'vitest';
import {
	firstJobPendingId,
	GATE_FIELD_ID,
	idForGateField,
	JOB_PASTE_MIN,
	stepForGateField,
	stepIndex,
	WIZARD_FIELD,
	WIZARD_STEP_HEADING
} from './wizard-validate';

describe('wizard step validation', () => {
	it('treats a URL as a complete job source', () => {
		expect(firstJobPendingId('https://example.com/job', '')).toBeNull();
	});

	it('treats a long paste as a complete job source', () => {
		expect(firstJobPendingId('', 'x'.repeat(JOB_PASTE_MIN))).toBeNull();
	});

	it('points at the URL field when both sources are pending', () => {
		expect(firstJobPendingId('', 'short')).toBe(WIZARD_FIELD.jobUrl);
		expect(firstJobPendingId('  ', '')).toBe(WIZARD_FIELD.jobUrl);
	});

	it('maps the legacy company step onto details for axis order', () => {
		expect(stepIndex('job')).toBe(0);
		expect(stepIndex('outputs')).toBe(1);
		expect(stepIndex('details')).toBe(2);
		expect(stepIndex('company')).toBe(2);
		expect(WIZARD_FIELD.outputsError).toBe('wizard-field-outputs-error');
	});

	it('maps Gate.fieldRef onto control ids and steps', () => {
		expect(idForGateField(undefined)).toBe(WIZARD_FIELD.outputs);
		expect(idForGateField('jobTitle')).toBe(GATE_FIELD_ID.jobTitle);
		expect(idForGateField('jobText')).toBe(WIZARD_FIELD.jobPaste);
		expect(idForGateField('facts')).toBe(WIZARD_FIELD.companyNotes);
		expect(idForGateField('profile')).toBe(WIZARD_FIELD.profile);
		expect(stepForGateField(undefined)).toBeNull();
		expect(stepForGateField('profile')).toBeNull();
		expect(stepForGateField('jobText')).toBe('job');
		expect(stepForGateField('jobTitle')).toBe('details');
		expect(stepForGateField('facts')).toBe('details');
		expect(WIZARD_STEP_HEADING).toBe('wizard-step-heading');
	});
});
