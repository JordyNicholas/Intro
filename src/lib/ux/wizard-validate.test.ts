import { describe, expect, it } from 'vitest';
import { firstJobPendingId, JOB_PASTE_MIN, stepIndex, WIZARD_FIELD } from './wizard-validate';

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
});
