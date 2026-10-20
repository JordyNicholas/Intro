import { describe, expect, it } from 'vitest';
import {
	firstJobPendingId,
	firstOutputsPendingId,
	JOB_PASTE_MIN,
	WIZARD_FIELD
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

	it('points at outputs when none are selected', () => {
		expect(firstOutputsPendingId([])).toBe(WIZARD_FIELD.outputs);
		expect(firstOutputsPendingId(['letter'])).toBeNull();
		expect(WIZARD_FIELD.outputsError).toBe('wizard-field-outputs-error');
	});
});
