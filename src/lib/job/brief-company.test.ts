import { describe, expect, it } from 'vitest';
import { buildCompanyBriefingDeterministic } from './brief-company';
import type { CompanyFact } from '$lib/domain/application';
import { cryptoRandomId } from '$lib/domain/profile';

function fact(claim: string): CompanyFact {
	return {
		id: cryptoRandomId(),
		claim,
		sourceType: 'job_post',
		status: 'proposed'
	};
}

describe('buildCompanyBriefingDeterministic', () => {
	it('builds a formal summary from claims without inventing employers', () => {
		const briefing = buildCompanyBriefingDeterministic({
			companyName: 'Acme Cloud',
			jobTitle: 'Platform Engineer',
			facts: [
				fact('Company: Acme Cloud'),
				fact('We build reliable data platforms for mid-market SaaS.')
			]
		});
		expect(briefing.summary).toMatch(/Acme Cloud/i);
		expect(briefing.summary).toMatch(/Platform Engineer/i);
		expect(briefing.summary).not.toMatch(/Company:\s*Acme/i);
		expect(briefing.themes.length).toBeGreaterThan(0);
		expect(briefing.via).toBe('deterministic');
	});

	it('ignores rejected facts', () => {
		const briefing = buildCompanyBriefingDeterministic({
			companyName: 'Acme',
			facts: [
				{ ...fact('Secret unapproved claim about Mars colony'), status: 'rejected' },
				fact('Company: Acme')
			]
		});
		expect(briefing.summary).not.toMatch(/Mars/i);
	});
});
