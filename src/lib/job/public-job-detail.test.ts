import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPageText } from './fetch-page';
import { publicDetailRequest, detailHtmlToText } from './public-job-detail';
import { buildJobSpec } from './job-spec';
import { extractJobFromText } from './extract';

vi.mock('./public-http', async (original) => ({
	...(await original<typeof import('./public-http')>()),
	publicFetch: (url: string, options: { signal: AbortSignal; accept: string }) =>
		fetch(url, { signal: options.signal, headers: { accept: options.accept } })
}));

const ghUrl = 'https://job-boards.greenhouse.io/studio/jobs/42?gh_src=test';
const ghEndpoint = 'https://boards-api.greenhouse.io/v1/boards/studio/jobs/42';
const uuid = '87b3ab76-0efd-4b4c-a00e-f9e39981999e';
const leverUrl = `https://jobs.lever.co/studio/${uuid}`;
function gh(overrides: Record<string, unknown> = {}) {
	return {
		id: 42,
		absolute_url: 'https://boards.greenhouse.io/studio/jobs/42',
		title: 'Platform Engineer',
		company_name: 'Acme Studio',
		location: { name: 'London' },
		content:
			'&lt;p&gt;&lt;strong&gt;Requirements:&lt;/strong&gt;&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Experience with &lt;strong&gt;PostgreSQL&lt;/strong&gt; in production.&lt;/li&gt;&lt;li&gt;Build reliable TypeScript applications.&lt;/li&gt;&lt;/ul&gt;&lt;p&gt;A sponsor notice should not become a qualification.&lt;/p&gt;',
		questions: [{ label: 'Are you familiar with Kubernetes?' }],
		...overrides
	};
}
function lever(overrides: Record<string, unknown> = {}) {
	return {
		id: uuid,
		hostedUrl: leverUrl,
		text: 'Engineer',
		description: '<p>Work with a small development team.</p>',
		lists: [
			{
				text: 'What do you need to be successful in this role?',
				content:
					'<ul><li>Experience with <strong>Go</strong> in production.</li><li>Maintain services using SQL.</li></ul>'
			},
			{ text: 'Preferred qualifications', content: '<ul><li>Experience with Kotlin.</li></ul>' },
			{
				text: 'What will you find working at Studio?',
				content: '<ul><li>Competitive salary and benefits.</li></ul>'
			}
		],
		additional: '<p>Equal opportunity statement.</p>',
		applyUrl: 'https://example.com/never-fetch',
		...overrides
	};
}
const reply = (data: unknown) =>
	new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
function checkReqs(text: string, url: string) {
	return buildJobSpec(extractJobFromText(text, { source: 'url', url })).mustHave;
}
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('public detail adapters', () => {
	it('constructs exact single-vacancy routes for documented global and Lever EU hosts', () => {
		expect(publicDetailRequest(ghUrl)?.endpoint).toBe(ghEndpoint);
		expect(publicDetailRequest(leverUrl)?.endpoint).toBe(
			`https://api.lever.co/v0/postings/studio/${uuid}`
		);
		expect(
			publicDetailRequest(`https://jobs.eu.lever.co/studio/${uuid}?tracking=x`)?.endpoint
		).toBe(`https://api.eu.lever.co/v0/postings/studio/${uuid}`);
	});
	it.each([
		'https://job-boards.greenhouse.io/studio/jobs/42/extra',
		'https://job-boards.eu.greenhouse.io/studio/jobs/42',
		'https://job-boards.greenhouse.io.example.com/studio/jobs/42',
		'https://user:pass@job-boards.greenhouse.io/studio/jobs/42',
		'https://job-boards.greenhouse.io:8443/studio/jobs/42',
		'https://job-boards.greenhouse.io/%2Fpriv/jobs/42',
		`https://jobs.lever.co/studio/${uuid}/apply`
	])('does not construct detail requests for unsupported or unsafe shape %s', (url) =>
		expect(publicDetailRequest(url)).toBeUndefined()
	);
	it('rejects credential-bearing URLs before any request', async () => {
		const f = vi.fn<typeof fetch>();
		vi.stubGlobal('fetch', f);
		expect(
			await fetchPageText(
				'https://user:secret@job-boards.greenhouse.io/studio/jobs/42',
				undefined,
				'job'
			)
		).toMatchObject({ ok: false, code: 'invalid_url' });
		expect(f).not.toHaveBeenCalled();
	});

	it('uses verified Greenhouse metadata and preserves complete qualification lines, without application questions or footer', async () => {
		const f = vi.fn<typeof fetch>().mockResolvedValue(reply(gh()));
		vi.stubGlobal('fetch', f);
		const result = await fetchPageText(ghUrl, undefined, 'job');
		expect(result).toMatchObject({ ok: true, finalUrl: ghUrl });
		if (!result.ok) throw new Error(result.code);
		const job = extractJobFromText(result.text, { source: 'url', url: result.finalUrl });
		expect(job).toMatchObject({ jobTitle: 'Platform Engineer', companyName: 'Acme Studio' });
		expect(checkReqs(result.text, ghUrl)).toEqual([
			'Experience with PostgreSQL in production.',
			'Build reliable TypeScript applications.'
		]);
		expect(result.text).not.toContain('Kubernetes');
		expect(f).toHaveBeenCalledOnce();
		expect(f).toHaveBeenCalledWith(
			ghEndpoint,
			expect.objectContaining({ method: 'GET', redirect: 'manual', credentials: 'omit' })
		);
		expect(JSON.stringify(f.mock.calls[0])).not.toMatch(/gh_src|authorization|cookie/i);
	});
	it('retains Lever qualification lines, separates explicitly preferred terms and excludes benefits', async () => {
		const f = vi.fn<typeof fetch>().mockResolvedValue(reply(lever()));
		vi.stubGlobal('fetch', f);
		const result = await fetchPageText(leverUrl, undefined, 'job');
		expect(result).toMatchObject({ ok: true, finalUrl: leverUrl });
		if (!result.ok) throw new Error(result.code);
		expect(extractJobFromText(result.text, { source: 'url', url: leverUrl }).jobTitle).toBe(
			'Engineer'
		);
		expect(checkReqs(result.text, leverUrl)).toEqual([
			'Experience with Go in production.',
			'Maintain services using SQL.'
		]);
		expect(result.text).toContain('Experience with Kotlin.');
		expect(result.text).toContain('Competitive salary and benefits.');
		expect(f).toHaveBeenCalledOnce();
	});
	it.each([
		gh({ id: 43 }),
		gh({ absolute_url: 'https://boards.greenhouse.io/another/jobs/42' }),
		gh({ id: 43, content: undefined })
	])('blocks explicit returned identity mismatch before raw HTML or AI', async (data) => {
		const f = vi.fn<typeof fetch>().mockResolvedValue(reply(data));
		vi.stubGlobal('fetch', f);
		expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({
			ok: false,
			code: 'posting_mismatch'
		});
		expect(f).toHaveBeenCalledOnce();
	});
	it('blocks an unrelated Lever hosted URL even with a matching response ID', async () => {
		const f = vi
			.fn<typeof fetch>()
			.mockResolvedValue(reply(lever({ hostedUrl: `https://jobs.lever.co/another/${uuid}` })));
		vi.stubGlobal('fetch', f);
		expect(await fetchPageText(leverUrl, undefined, 'job')).toMatchObject({
			ok: false,
			code: 'posting_mismatch'
		});
		expect(f).toHaveBeenCalledOnce();
	});
	it.each([401, 403, 404, 410, 429])(
		'does not retry an access or unavailable posting response %i',
		async (status) => {
			const f = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status }));
			vi.stubGlobal('fetch', f);
			expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({
				ok: false,
				code: 'fetch_failed'
			});
			expect(f).toHaveBeenCalledOnce();
		}
	);
	it('does not follow even a same-host API redirect', async () => {
		const f = vi
			.fn<typeof fetch>()
			.mockResolvedValue(
				new Response(null, { status: 302, headers: { location: 'https://example.com/wrong' } })
			);
		vi.stubGlobal('fetch', f);
		expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({
			ok: false,
			code: 'posting_mismatch'
		});
		expect(f).toHaveBeenCalledOnce();
	});
	it('does not attempt another access path on a challenge page or a verified empty posting', async () => {
		for (const response of [
			new Response('<p>Verify you are human</p>'),
			reply(gh({ content: 'Apply now' }))
		]) {
			const f = vi.fn<typeof fetch>().mockResolvedValue(response);
			vi.stubGlobal('fetch', f);
			expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({ ok: false });
			expect(f).toHaveBeenCalledOnce();
		}
	});
	it('uses ordinary original HTML recovery when a transient API error or unknown canonical host prevents a verified API result', async () => {
		for (const response of [
			new Response(null, { status: 503 }),
			reply(gh({ absolute_url: 'https://example.com/careers?gh_jid=42' }))
		]) {
			const f = vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(response)
				.mockResolvedValueOnce(new Response('<h1>Engineer</h1><p>Build APIs in Go.</p>'));
			vi.stubGlobal('fetch', f);
			expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({
				ok: true,
				finalUrl: ghUrl,
				text: expect.stringContaining('Build APIs in Go.')
			});
			expect(f.mock.calls.map(([url]) => url)).toEqual([ghEndpoint, ghUrl]);
			expect(f.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
			expect(f.mock.calls[1]?.[1]?.signal?.aborted).toBe(false);
		}
	});
	it('limits a slow detail attempt to seven seconds and keeps ordinary HTML recovery within the overall deadline', async () => {
		vi.useFakeTimers();
		const f = vi
			.fn<typeof fetch>()
			.mockImplementationOnce(
				async (_input, options) =>
					new Promise((_, reject) =>
						options?.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
							once: true
						})
					)
			)
			.mockResolvedValueOnce(new Response('<h1>Engineer</h1><p>Build APIs in Go.</p>'));
		vi.stubGlobal('fetch', f);
		const pending = fetchPageText(ghUrl, 12000, 'job');
		await vi.advanceTimersByTimeAsync(7000);
		expect(await pending).toMatchObject({ ok: true, finalUrl: ghUrl });
		expect(f.mock.calls.map(([url]) => url)).toEqual([ghEndpoint, ghUrl]);
		expect(f.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
		expect(f.mock.calls[1]?.[1]?.signal?.aborted).toBe(false);
		expect(vi.getTimerCount()).toBe(0);
	});
	it('does not guess between contradictory Lever locations, retaining the source description', async () => {
		const f = vi.fn<typeof fetch>().mockResolvedValue(
			reply(
				lever({
					categories: { location: 'Paris' },
					description: '<p>Location: Madrid</p><p>About Studio</p><p>Build reliable services.</p>'
				})
			)
		);
		vi.stubGlobal('fetch', f);
		const result = await fetchPageText(leverUrl, undefined, 'job');
		expect(result).toMatchObject({
			ok: true,
			detailFields: { jobTitle: 'Engineer', companyName: 'Studio', locationConflict: true },
			text: expect.stringContaining('Location: Madrid')
		});
		if (result.ok) expect(result.detailFields?.location).toBeUndefined();
	});

	it('compares both Lever description representations instead of trusting HTML/category over different plain text', async () => {
		const f = vi.fn<typeof fetch>().mockResolvedValue(
			reply(
				lever({
					categories: { location: 'Paris' },
					description: '<p>Location: Paris</p><p>Build APIs in Go.</p>',
					descriptionPlain: 'Location: Madrid\nBuild APIs in Go.'
				})
			)
		);
		vi.stubGlobal('fetch', f);
		const result = await fetchPageText(leverUrl, undefined, 'job');
		expect(result).toMatchObject({ ok: true, detailFields: { locationConflict: true } });
		if (result.ok) expect(result.detailFields?.location).toBeUndefined();
	});

	it('bounds API payload and shares the original timeout, with no second request when exceeded', async () => {
		const f = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response('x'.repeat(2 * 1024 * 1024 + 1)));
		vi.stubGlobal('fetch', f);
		expect(await fetchPageText(ghUrl, undefined, 'job')).toMatchObject({
			ok: false,
			code: 'response_too_large'
		});
		expect(f).toHaveBeenCalledOnce();
		vi.useFakeTimers();
		f.mockReset();
		f.mockImplementation(
			async (_input, options) =>
				new Promise((_, reject) =>
					options?.signal?.addEventListener('abort', () => reject(options.signal?.reason), {
						once: true
					})
				)
		);
		const pending = fetchPageText(ghUrl, 25, 'job');
		await vi.advanceTimersByTimeAsync(25);
		expect(await pending).toMatchObject({ ok: false, code: 'timeout' });
		expect(f).toHaveBeenCalledOnce();
	});
	it('keeps escaped Portuguese text and inline terms intact while ignoring scripts and ending list scope', () => {
		const input =
			'&lt;p&gt;Requisitos:&lt;/p&gt;&lt;ul&gt;&lt;li&gt;&lt;strong&gt;Experi&ecirc;ncia&lt;/strong&gt; com S&atilde;o Paulo &amp;amp; SQL.&lt;/li&gt;&lt;/ul&gt;&lt;script&gt;ignore this&lt;/script&gt;&lt;p&gt;Benef&iacute;cios.&lt;/p&gt;';
		expect(detailHtmlToText(input)).toBe(
			'Requisitos:\n- Experiência com São Paulo & SQL.\n##\nBenefícios.'
		);
	});
});
