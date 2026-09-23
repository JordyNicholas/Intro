import { describe, expect, it } from 'vitest';
import { wizardHasProgress } from './confirm-interrupt';

describe('wizardHasProgress', () => {
	it('is false for a fresh job step', () => {
		expect(wizardHasProgress({ step: 'job' })).toBe(false);
	});

	it('is true once past the job step', () => {
		expect(wizardHasProgress({ step: 'company' })).toBe(true);
		expect(wizardHasProgress({ step: 'outputs' })).toBe(true);
	});

	it('is true when job URL or paste is present', () => {
		expect(wizardHasProgress({ step: 'job', jobUrl: 'https://example.com/job' })).toBe(true);
		expect(
			wizardHasProgress({
				step: 'job',
				jobPaste: 'x'.repeat(40)
			})
		).toBe(true);
	});
});
