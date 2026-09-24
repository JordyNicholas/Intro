import { describe, expect, it } from 'vitest';
import { briefingMatchesLang, buildCompanyBriefingDeterministic } from './brief-company';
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
		expect(briefing.lang).toBe('en');
		expect(briefing.themes.length).toBeGreaterThan(0);
		expect(briefing.via).toBe('deterministic');
	});

	it('tags PT briefing language', () => {
		const briefing = buildCompanyBriefingDeterministic({
			companyName: 'Acme',
			jobTitle: 'Engenheiro',
			lang: 'pt',
			facts: [fact('We build reliable data platforms for mid-market SaaS.')]
		});
		expect(briefing.lang).toBe('pt');
		expect(briefing.summary).toMatch(/vaga:/i);
	});

	it('clips Portuguese notes on a word boundary and drops function-word themes', () => {
		const word = 'tecnologia';
		const notes = `${'Na Cielo, a tecnologia para pagamentos está aqui. Somos um time. '}${Array.from({ length: 40 }, () => word).join(' ')}`;
		const briefing = buildCompanyBriefingDeterministic({
			lang: 'pt',
			facts: [fact(notes)]
		});
		expect(briefing.summary.length).toBeLessThanOrEqual(600);
		expect(briefing.summary.endsWith(word)).toBe(true);
		expect(briefing.themes).not.toContain('para');
		expect(briefing.themes).not.toContain('somos');
		expect(briefing.themes).not.toContain('aqui');
		expect(briefing.themes).not.toContain('pt');
		expect(briefing.themes).toContain('tecnologia');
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

describe('briefingMatchesLang', () => {
	it('rejects cross-language reuse', () => {
		expect(briefingMatchesLang({ summary: 'Acme role.', themes: ['acme'], lang: 'en' }, 'pt')).toBe(
			false
		);
		expect(
			briefingMatchesLang({ summary: 'Acme — vaga.', themes: ['acme'], lang: 'pt' }, 'pt')
		).toBe(true);
		// Legacy briefings without lang only reuse for EN
		expect(briefingMatchesLang({ summary: 'Acme role.', themes: ['acme'] }, 'en')).toBe(true);
		expect(briefingMatchesLang({ summary: 'Acme role.', themes: ['acme'] }, 'pt')).toBe(false);
	});
});
