import { describe, expect, it, vi } from 'vitest';
import { briefCompany, buildCompanyBriefingDeterministic } from './brief-company';
import type { CompleteJsonInput } from '$lib/domain/ai-connection';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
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

const approvedFirst = {
	...fact('Acme builds data platforms for regional retailers.'),
	id: 'retail',
	status: 'approved' as const
};
const approvedSecond = {
	...fact('Acme maintains tools for reliable inventory reporting.'),
	id: 'inventory',
	status: 'approved' as const
};
const proposed = fact('Acme operates a public transport network.');

// Deliberately exercise untyped runtime provider data, not the TypeScript declaration.
function providerReply(body: unknown) {
	const request = vi.fn(async (input: CompleteJsonInput): Promise<unknown> => {
		void input;
		return body;
	});
	return {
		id: 'company-fixture',
		request,
		async completeJson<T>(input: CompleteJsonInput): Promise<T> {
			return (await request(input)) as T;
		}
	};
}

describe('briefCompany', () => {
	it('renders the provider’s selection verbatim from approved facts, without transmitting unreviewed data', async () => {
		const provider = providerReply({ factRefs: ['company_fact:2'] });
		const result = await briefCompany(
			{
				facts: [proposed, approvedFirst, { ...proposed, status: 'rejected' }, approvedSecond]
			},
			provider
		);
		expect(result).toMatchObject({
			via: 'llm',
			sourceFactIds: ['inventory']
		});
		expect(result.summary).toContain(approvedSecond.claim);
		expect(result.summary).not.toContain(approvedFirst.claim);
		expect(JSON.stringify(provider.request.mock.calls)).not.toContain(proposed.claim);
		expect(provider.request).toHaveBeenCalledWith(
			expect.objectContaining({
				timeoutMs: 30_000,
				skipRepair: true
			})
		);
	});

	it('does not call the provider or display unreviewed claims when none are approved', async () => {
		const provider = providerReply({ factRefs: ['company_fact:1'] });
		const result = await briefCompany({ facts: [proposed] }, provider);
		expect(provider.request).not.toHaveBeenCalled();
		expect(result).toMatchObject({ summary: 'Target employer.', via: 'deterministic' });
	});

	it('bounds candidate count and length before requesting a selection', async () => {
		const provider = providerReply({ factRefs: ['company_fact:20', 'company_fact:1'] });
		const facts = [
			{ ...approvedFirst, claim: 'Extremely long claim: ' + 'word '.repeat(200) },
			...Array.from({ length: 21 }, (_, i) => ({
				...approvedSecond,
				id: `fact-${i + 1}`,
				claim: `Acme publishes a regional inventory bulletin for market ${i + 1}.`
			}))
		];
		const result = await briefCompany({ facts }, provider);
		expect(result.sourceFactIds).toEqual(['fact-20', 'fact-1']);
		const [{ messages }] = provider.request.mock.calls[0];
		const { approvedCompanyFacts } = JSON.parse(messages[1].content);
		expect(approvedCompanyFacts).toHaveLength(20);
		expect(approvedCompanyFacts[0].claim).toBe(facts[1].claim);
	});

	it('keeps the deterministic briefing when the provider rejects the request', async () => {
		const provider = providerReply(null);
		provider.request.mockRejectedValueOnce(new Error('fixture timeout'));
		const result = await briefCompany({ facts: [approvedFirst] }, provider);
		expect(result.summary).toContain(approvedFirst.claim);
		expect(result.via).toBe('deterministic');
		expect(provider.request).toHaveBeenCalledTimes(1);
	});

	it('does not request or apply a selection for a cancelled generation', async () => {
		const controller = new AbortController();
		const input = { facts: [approvedFirst, approvedSecond], signal: controller.signal };
		const provider = providerReply({ factRefs: ['company_fact:2'] });
		provider.request.mockImplementationOnce(async () => {
			controller.abort();
			return { factRefs: ['company_fact:2'] };
		});
		const result = await briefCompany(input, provider);
		expect(provider.request).toHaveBeenCalledWith(
			expect.objectContaining({ signal: input.signal })
		);
		expect(result).toMatchObject({ via: 'deterministic' });
		await briefCompany(input, provider);
		expect(provider.request).toHaveBeenCalledTimes(1);
	});

	const job: JobTarget = {
		source: 'url',
		url: 'https://example.com/jobs/platform-engineer',
		rawText: 'Maintain billing APIs.',
		companyName: 'Acme',
		jobTitle: 'Platform Engineer',
		keywords: []
	};

	it('reuses unchanged verified references, not the saved prose', async () => {
		const input = { facts: [approvedFirst, approvedSecond], job };
		const provider = providerReply({ factRefs: ['company_fact:2'] });
		const first = await briefCompany(input, provider);
		const next = await briefCompany(
			{
				...input,
				cachedBriefing: { ...first, summary: 'Outdated summary.', themes: ['outdated'] }
			},
			provider
		);
		expect(next).toEqual(first);
		expect(next.summary).toContain(approvedSecond.claim);
		expect(provider.request).toHaveBeenCalledTimes(1);
	});

	it.each([
		['a posting change', { job: { ...job, rawText: 'Build scheduling APIs.' } }],
		[
			'an approval change',
			{ facts: [approvedFirst, { ...approvedSecond, status: 'rejected' as const }] }
		],
		[
			'an edited claim',
			{
				facts: [
					approvedFirst,
					{ ...approvedSecond, claim: 'Acme manages warehouse reconciliation.' }
				]
			}
		],
		['a language change', { lang: 'pt' as const }],
		['a model change', { briefingConnection: { model: 'fixture-b' } }]
	])('does not reuse a briefing after %s', async (_label, change) => {
		const input = {
			facts: [approvedFirst, approvedSecond],
			job,
			briefingConnection: { model: 'fixture-a' }
		};
		const provider = providerReply({ factRefs: ['company_fact:2'] });
		const first = await briefCompany(input, provider);
		provider.request.mockResolvedValueOnce({ factRefs: ['company_fact:1'] });
		const next = await briefCompany({ ...input, ...change, cachedBriefing: first }, provider);
		expect(provider.request).toHaveBeenCalledTimes(2);
		expect(next.sourceFactIds).toEqual(['retail']);
	});

	it('does not reuse a selection with unknown saved references', async () => {
		const input = { facts: [approvedFirst, approvedSecond], job };
		const provider = providerReply({ factRefs: ['company_fact:2'] });
		const first = await briefCompany(input, provider);
		provider.request.mockResolvedValueOnce({ factRefs: ['company_fact:1'] });
		const next = await briefCompany(
			{
				...input,
				cachedBriefing: { ...first, sourceFactIds: ['unknown'] }
			},
			provider
		);
		expect(next.sourceFactIds).toEqual(['retail']);
		expect(provider.request).toHaveBeenCalledTimes(2);
	});

	it.each([
		null,
		{ factRefs: [] },
		{ factRefs: 'company_fact:1' },
		{ factRefs: ['company_fact:1', 'company_fact:1'] },
		{ factRefs: ['company_fact:3'] },
		{ factRefs: ['experience:1'] },
		{ factRefs: Array.from({ length: 5 }, (_, i) => `company_fact:${i + 1}`) },
		{ factRefs: ['company_fact:1'], summary: 'Unknown external claim.' }
	])('keeps the deterministic briefing on an invalid result %#', async (body) => {
		const input = { facts: [proposed, approvedFirst, approvedSecond], lang: 'pt' as const };
		const provider = providerReply(body);
		const fallback = await briefCompany(input, null);
		const result = await briefCompany(input, provider);
		expect(result).toMatchObject({
			summary: fallback.summary,
			themes: fallback.themes,
			toneNotes: fallback.toneNotes,
			lang: 'pt',
			via: 'deterministic'
		});
		expect(result.summary).not.toContain(proposed.claim);
		expect(provider.request).toHaveBeenCalledTimes(1);
	});
});
