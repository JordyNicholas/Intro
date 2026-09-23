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
		expect(facts.some((f) => /^Company:.*Acme/i.test(f.claim))).toBe(true);
		expect(facts.some((f) => /^Role:/i.test(f.claim))).toBe(true);
	});

	it('drops UI chrome that looks like a fact', () => {
		const job = extractJobFromText(
			`
Software Engineer
Acme

This button displays the currently selected search type. When expanded it provides a list of search options.

We build tools for operators who care about uptime.
`,
			{ source: 'paste' }
		);
		const facts = factsFromJob(job);
		expect(facts.every((f) => !/this button displays/i.test(f.claim))).toBe(true);
	});
});
