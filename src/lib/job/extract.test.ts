import { describe, expect, it } from 'vitest';
import {
	applyManualJobTitle,
	extractJobFromText,
	factsFromEmbeddedOrg,
	factsFromJob,
	factsFromUserNotes
} from './extract';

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

	it('reads a LinkedIn /jobs/view title from the role line, not the document title', () => {
		const chrome = Array.from({ length: 14 }, (_, i) => `chrome line ${i} about the board`);
		const text = [
			'Desenvolvedor(a) Backend Júnior at LINA — São Paulo, São Paulo, Brazil | LinkedIn Jobs',
			...chrome,
			'Desenvolvedor(a) Backend Júnior',
			'LINA',
			'São Paulo, São Paulo, Brazil',
			'',
			'Desenvolver e evoluir serviços backend que sustentam integrações seguras e escaláveis para nossos clientes.'
		].join('\n');
		const job = extractJobFromText(text, {
			source: 'url',
			url: 'https://www.linkedin.com/jobs/view/4471148613/'
		});
		expect(job.jobTitle).toBe('Desenvolvedor(a) Backend Júnior');
		expect(job.companyName).toBe('LINA');
		expect(job.location).toBe('São Paulo, São Paulo, Brazil');
		expect(job.companyName).not.toMatch(/São Paulo/);
	});

	it('keeps a manual title after a successful fetch', () => {
		const fetched = extractJobFromText(
			'Senior Platform Engineer\nWe build tools for customers who need uptime.',
			{
				source: 'url',
				url: 'https://www.linkedin.com/jobs/view/4471148613/'
			}
		);
		expect(fetched.jobTitle).toBe('Senior Platform Engineer');
		const titled = applyManualJobTitle(fetched, { jobTitle: 'Backend Engineer' });
		expect(titled.jobTitle).toBe('Backend Engineer');
	});

	it('fills an empty fetched title from the paste', () => {
		const fetched = extractJobFromText(
			'We build reliable platforms for customers who need uptime.',
			{ source: 'url', url: 'https://example.com/jobs/1' }
		);
		expect(fetched.jobTitle).toBeUndefined();
		const titled = applyManualJobTitle(fetched, {
			paste: 'Staff Engineer\nAcme\nWe build reliable platforms for customers who need uptime.'
		});
		expect(titled.jobTitle).toBe('Staff Engineer');
	});
});

describe('factsFromUserNotes', () => {
	it('rejoins a headline, drops icon labels, and keeps more than eight lines', () => {
		const notes = [
			'Somos a ponte que conecta',
			'empresas ao universo de oportunidades',
			'do Open Finance.',
			'Ícone espírito colaborativo',
			...Array.from(
				{ length: 9 },
				(_, i) =>
					`Nossa tecnologia ${i} conecta empresas a oportunidades reais do mercado financeiro.`
			)
		].join('\n');
		const facts = factsFromUserNotes(notes);
		expect(facts.some((fact) => /Ícone espírito/i.test(fact.claim))).toBe(false);
		expect(facts[0]?.claim).toBe(
			'Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.'
		);
		expect(facts.length).toBeGreaterThan(8);
	});
});

describe('factsFromEmbeddedOrg', () => {
	it('emits company facts from JSON-LD when the page body is empty', () => {
		const facts = factsFromEmbeddedOrg(
			{
				name: 'Lina OpenX',
				description:
					'Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.',
				locality: 'São Paulo'
			},
			'https://linaopenx.com.br/quem-somos'
		);
		expect(facts.some((fact) => fact.claim === 'Company: Lina OpenX')).toBe(true);
		expect(facts.some((fact) => fact.claim === 'Location: São Paulo')).toBe(true);
		expect(facts.some((fact) => /Open Finance/.test(fact.claim))).toBe(true);
	});
});
