import { describe, expect, it } from 'vitest';
import { extractJobFromText, factsFromJob } from './extract';

const SAMPLE = `
Senior Platform Engineer
Acme Cloud — Remote (Brazil)

Company: Acme Cloud

We build reliable data platforms for mid-market SaaS.

Requirements:
- TypeScript
- AWS
- PostgreSQL
`;

describe('extractJobFromText', () => {
	it('pulls title, company, and keywords', () => {
		const job = extractJobFromText(SAMPLE, { source: 'paste' });
		expect(job.jobTitle).toMatch(/Platform Engineer/i);
		expect(job.companyName).toMatch(/Acme/i);
		expect(job.keywords.length).toBeGreaterThan(0);
	});

	it('builds proposed facts from the job', () => {
		const job = extractJobFromText(SAMPLE, { source: 'paste', url: 'https://example.com/job' });
		const facts = factsFromJob(job);
		expect(facts.every((f) => f.status === 'proposed')).toBe(true);
		expect(facts.some((f) => /Acme/i.test(f.claim))).toBe(true);
	});
});
