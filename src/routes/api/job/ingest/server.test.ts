import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveProvider } from '$lib/ai/registry';
import { fetchPageText } from '$lib/job/fetch-page';
import type { AiConnection, LlmProvider } from '$lib/domain/ai-connection';
import { POST } from './+server';

vi.mock('$lib/job/fetch-page', () => ({ fetchPageText: vi.fn() }));
vi.mock('$lib/ai/registry', () => ({ resolveProvider: vi.fn() }));

const url = 'https://example.com/jobs/senior-platform-engineer';
const text = 'Acme Cloud is hiring a Platform Engineer to develop reliable TypeScript services.';
const connection: AiConnection = { kind: 'local', provider: 'ollama', status: 'ready' };
const completeJson = vi.fn<LlmProvider['completeJson']>();

async function ingest(body: Record<string, unknown>) {
	const request = new Request('http://localhost/api/job/ingest', {
		method: 'POST',
		body: JSON.stringify(body)
	});
	const result = await POST({ request } as Parameters<typeof POST>[0]);
	expect(result.ok).toBe(true);
	return result.json();
}

describe('job import outcome', () => {
	beforeEach(() => {
		vi.resetAllMocks();
		vi.mocked(resolveProvider).mockReturnValue({
			id: 'fixture',
			completeJson: completeJson as LlmProvider['completeJson']
		});
		vi.mocked(fetchPageText).mockResolvedValue({
			ok: false,
			code: 'fetch_failed',
			message: 'Could not fetch the job page.'
		});
	});

	it.each([
		'fetch_failed',
		'timeout',
		'response_too_large',
		'blocked_url',
		'public_proxy_unavailable',
		'posting_mismatch',
		'ambiguous_posting'
	] as const)('keeps %s and the posted text when AI refines the paste fallback', async (code) => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({ ok: false, code, message: 'Fetch failed.' });
		completeJson.mockResolvedValue({
			jobTitle: 'Platform Engineer',
			keywords: ['TypeScript'],
			proposedFacts: []
		});
		const reply = await ingest({ url, text, assist: true, connection });
		expect(reply).toMatchObject({
			outcome: { source: 'paste_fallback', assistance: 'llm', fetchFailure: code },
			job: { source: 'paste', url, rawText: text },
			via: 'paste_fallback+llm'
		});
		expect(completeJson).toHaveBeenCalledOnce();
		if (code === 'blocked_url' || code === 'public_proxy_unavailable') {
			expect(JSON.stringify(completeJson.mock.calls)).not.toContain(url);
		}
	});

	it.each([
		'posting_mismatch',
		'ambiguous_posting',
		'blocked_url',
		'public_proxy_unavailable'
	] as const)('does not send a rejected %s vacancy to AI without pasted evidence', async (code) => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: false,
			code,
			message: 'Select the original vacancy.'
		});
		const response = await POST({
			request: new Request('http://localhost/api/job/ingest', {
				method: 'POST',
				body: JSON.stringify({
					url: 'https://job-boards.greenhouse.io/example/jobs/42',
					assist: true,
					connection
				})
			})
		} as Parameters<typeof POST>[0]);
		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({ ok: false, code, fallback: 'paste' });
		expect(completeJson).not.toHaveBeenCalled();
	});

	it('preserves verified detail fields against an assisted extraction and leaves conflicting location unresolved', async () => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: true,
			finalUrl: url,
			text: 'Job title: Platform Engineer\nCompany: Acme Studio\nLocation: Madrid\nRequirements:\n- Build APIs in Go.\nOther Consultant works in Paris.',
			detailFields: {
				jobTitle: 'Platform Engineer',
				companyName: 'Acme Studio',
				locationConflict: true
			}
		});
		completeJson.mockResolvedValue({
			jobTitle: 'Other Consultant',
			companyName: 'Other Consultant',
			location: 'Madrid',
			keywords: ['Go'],
			proposedFacts: []
		});
		const reply = await ingest({ url, assist: true, connection });
		expect(reply.job).toMatchObject({ jobTitle: 'Platform Engineer', companyName: 'Acme Studio' });
		expect(reply.job.location).toBeUndefined();
		expect(reply.outcome).toMatchObject({
			source: 'url',
			assistance: 'llm',
			locationConflict: true
		});
		expect(reply.facts).not.toContainEqual(expect.objectContaining({ claim: 'Location: Madrid' }));
		expect(reply.facts).toContainEqual(expect.objectContaining({ claim: 'Company: Acme Studio' }));
	});

	it.each([
		{
			name: 'English',
			title: 'Platform Engineer',
			posting:
				'Acme Cloud is hiring a Platform Engineer to build TypeScript services.\n\nAcme sponsors visas only for current employees. Acme operates in Toronto. Our partner operates in Lima.',
			valid: 'ACME OPERATES IN TORONTO',
			sourceQuote: 'Acme operates in Toronto.',
			dropped: ['Acme sponsors visas', 'Acme operates in Lima.']
		},
		{
			name: 'Brazilian Portuguese',
			title: 'Engenheira de Plataforma',
			posting:
				'A Acme Cloud busca Engenheira de Plataforma para desenvolver serviços com TypeScript.\n\nA Acme não oferece\npatrocínio de vistos. A Acme opera em Recife. Nossa parceira opera em Salvador.',
			valid: 'A ACME OPERA EM RECIFE',
			sourceQuote: 'A Acme opera em Recife.',
			dropped: ['A Acme oferece patrocínio de vistos.', 'A Acme opera em Salvador.']
		}
	])('keeps full posting quotes rather than recombining words in $name', async (fixture) => {
		completeJson.mockResolvedValue({
			jobTitle: fixture.title,
			keywords: ['TypeScript'],
			proposedFacts: [fixture.valid, ...fixture.dropped].map((claim) => ({ claim }))
		});
		const reply = await ingest({ url, text: fixture.posting, assist: true, connection });
		expect(reply).toMatchObject({
			outcome: { source: 'paste_fallback', fetchFailure: 'fetch_failed', assistance: 'llm' },
			job: { source: 'paste', url, rawText: fixture.posting }
		});
		expect(reply.facts).toEqual([
			expect.objectContaining({
				claim: fixture.sourceQuote,
				status: 'proposed',
				sourceType: 'job_post',
				sourceUrl: url,
				via: 'llm'
			})
		]);
	});

	it.each([
		['missing required fields', { jobTitle: 'Platform Engineer', keywords: ['TypeScript'] }],
		[
			'a malformed keyword',
			{ jobTitle: 'Platform Engineer', keywords: ['TypeScript', 11], proposedFacts: [] }
		],
		[
			'a malformed fact',
			{ jobTitle: 'Platform Engineer', keywords: ['TypeScript'], proposedFacts: [null] }
		],
		[
			'oversized keyword list',
			{ jobTitle: 'Platform Engineer', keywords: Array(31).fill('TypeScript'), proposedFacts: [] }
		],
		['oversized field', { jobTitle: 'a'.repeat(161), keywords: [], proposedFacts: [] }]
	])('keeps the recovered posting when the provider returns %s', async (_case, reply) => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: false,
			code: 'timeout',
			message: 'Fetch timed out.'
		});
		completeJson.mockResolvedValue(reply);
		const kept = await ingest({ url, text, assist: true, connection });
		expect(kept).toMatchObject({
			outcome: { source: 'paste_fallback', fetchFailure: 'timeout', assistance: 'fallback' },
			job: { source: 'paste', url, rawText: text },
			via: 'paste_fallback'
		});
		expect(kept.facts.every((fact: { via?: string }) => fact.via !== 'llm')).toBe(true);
		expect(completeJson).toHaveBeenCalledOnce();
	});

	it('returns the timeout and paste recovery when there is no title or description', async () => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: false,
			code: 'timeout',
			message: 'The page took too long to load.'
		});
		const request = new Request('http://localhost/api/job/ingest', {
			method: 'POST',
			body: JSON.stringify({ url: 'https://example.com/' })
		});
		const response = await POST({ request } as Parameters<typeof POST>[0]);
		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({ ok: false, code: 'timeout', fallback: 'paste' });
	});

	it('reports title-only recovery and skips the provider with no description', async () => {
		const reply = await ingest({ url, assist: true, connection });
		expect(reply).toMatchObject({
			outcome: {
				source: 'url_title',
				assistance: 'needs_description',
				fetchFailure: 'fetch_failed'
			},
			job: { source: 'url', url, jobTitle: 'Senior Platform Engineer', rawText: '' }
		});
		expect(resolveProvider).not.toHaveBeenCalled();
		expect(completeJson).not.toHaveBeenCalled();
	});

	it.each([
		'Careers at Example | Sign in to your account | Browse open roles by location | Learn more about our company | Privacy policy | Terms of service',
		'Carreiras na Example • Entre na sua conta • Busque por vagas abertas na sua cidade • Conheça a nossa empresa • Política de privacidade',
		'Senior Platform Engineer\nCompany: Example Cloud Services\nLocation: São Paulo, Brazil\nRemote | Full time | Apply now',
		'Responsibilities: View open jobs',
		'Requisitos: Experiência com',
		'Requirements\nExample Cloud Careers',
		'Build your career.',
		'Desenvolva sua carreira.'
	])('treats page chrome or metadata without a description as title-only: %s', async (page) => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({ ok: true, text: page, finalUrl: url });
		const reply = await ingest({ url, assist: true, connection });
		expect(reply).toMatchObject({
			outcome: { source: 'url_title', assistance: 'needs_description', fetchFailure: 'empty_text' },
			job: { url, jobTitle: 'Senior Platform Engineer', rawText: '' }
		});
		expect(resolveProvider).not.toHaveBeenCalled();
	});

	it('uses the supplied description when a reachable page has no posting text', async () => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: true,
			text: 'Sign in to view this job. Create your account to explore open opportunities.',
			finalUrl: url
		});
		const reply = await ingest({ url, text });
		expect(reply).toMatchObject({
			outcome: { source: 'paste_fallback', fetchFailure: 'empty_text' },
			job: { source: 'paste', url, rawText: text }
		});
	});

	it.each([
		'Build APIs in Go.',
		'Maintain billing APIs.',
		'Responsibilities: Maintain billing APIs.',
		'Manter APIs internas.',
		'Requisitos: Experiência com PostgreSQL.',
		'Desenvolva APIs em Go.',
		'Platform Engineer\nResponsibilities\nNode.js APIs for billing and TypeScript services for account events.',
		'Engenheira de Plataforma\nRequisitos: experiência com aplicações Node.js e bancos PostgreSQL.'
	])('accepts a real role description from a reachable page: %s', async (description) => {
		vi.mocked(fetchPageText).mockResolvedValueOnce({
			ok: true,
			text: description,
			finalUrl: url
		});
		const reply = await ingest({ url });
		expect(reply.outcome).toEqual({ source: 'url', assistance: 'off' });
		expect(reply.job.rawText).toBe(description);
	});

	it('describes a direct paste with assistance off', async () => {
		const reply = await ingest({ text });
		expect(reply.outcome).toEqual({ source: 'paste', assistance: 'off' });
		expect(fetchPageText).not.toHaveBeenCalled();
	});
});
