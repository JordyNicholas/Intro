import { describe, expect, it } from 'vitest';
import { applicationWithJobHints, repairGluedCompany } from './job-url';
import { emptyJobTarget, createApplication } from '$lib/domain/application';

describe('repairGluedCompany', () => {
	it('splits a LinkedIn location off the company name', () => {
		const job = repairGluedCompany(
			emptyJobTarget({
				companyName: 'LINA — São Paulo, São Paulo, Brazil',
				source: 'url',
				url: 'https://www.linkedin.com/jobs/view/4471148613/'
			})
		);
		expect(job.companyName).toBe('LINA');
		expect(job.location).toBe('São Paulo, São Paulo, Brazil');
	});
});

describe('applicationWithJobHints', () => {
	it('renames a stored application whose label is the glued company', () => {
		const stored = createApplication({
			job: emptyJobTarget({
				companyName: 'LINA — São Paulo, São Paulo, Brazil',
				source: 'url'
			}),
			outputs: ['letter']
		});
		const repaired = applicationWithJobHints(stored);
		expect(repaired.job.companyName).toBe('LINA');
		expect(repaired.label).toBe('LINA');
	});
});
