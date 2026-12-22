import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnsafePublicUrlError } from './public-http';
import {
	discoverAboutLinks,
	fetchPageText,
	isSocialProfileUrl,
	proseFromModule,
	readableFromHtml
} from './fetch-page';

vi.mock('./public-http', async (original) => ({
	...(await original<typeof import('./public-http')>()),
	publicFetch: (url: string, options: { signal: AbortSignal; accept: string }) =>
		fetch(url, { signal: options.signal, headers: { accept: options.accept } })
}));

describe('fetchPageText deadline', () => {
	const url = 'https://example.com/jobs';

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	function waitForAbort(signal: AbortSignal | null | undefined) {
		return new Promise<never>((_, reject) =>
			signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
		);
	}

	it.each(['headers', 'body', 'fallback script'] as const)(
		'reports a timeout while waiting for %s',
		async (stage) => {
			vi.useFakeTimers();
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>().mockImplementation(async (input, options) => {
					if (stage === 'headers' || String(input).endsWith('/vacancy.js')) {
						return waitForAbort(options?.signal);
					}
					if (stage === 'body') {
						return new Response(new ReadableStream<Uint8Array>());
					}
					return new Response('<script src="/vacancy.js"></script>');
				})
			);

			const pending = fetchPageText(url, 25);
			await vi.advanceTimersByTimeAsync(25);
			expect(await pending).toMatchObject({ ok: false, code: 'timeout' });
		}
	);

	it('keeps an early network failure distinct and clears its deadline', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')));

		expect(await fetchPageText(url, 25)).toMatchObject({ ok: false, code: 'unreachable' });
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('job page fetch', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('passes a short visible description to job intake', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<p>Build APIs in Go.</p>')));
		const reply = await fetchPageText('https://example.com/jobs/api-engineer', undefined, 'job');
		expect(reply).toMatchObject({ ok: true, text: 'Build APIs in Go.' });
	});

	it('offers paste recovery when the main page exceeds the import limit', async () => {
		const html = '<p>Example career information.</p>'.repeat(65_537);
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(html)));
		const reply = await fetchPageText('https://example.com/jobs/platform', undefined, 'job');
		expect(reply).toMatchObject({ ok: false, code: 'response_too_large' });
	});

	it('tries the next optional script if an earlier one exceeds the limit', async () => {
		const fetchFixture = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				new Response('<script src="/general.js"></script><script src="/posting.js"></script>')
			)
			.mockResolvedValueOnce(new Response('/* General careers information. */'.repeat(12_600)))
			.mockResolvedValueOnce(
				new Response('const posting = "Maintain billing APIs for regional retailers.";')
			);
		vi.stubGlobal('fetch', fetchFixture);
		const reply = await fetchPageText('https://example.com/jobs/platform', undefined, 'job');
		expect(reply).toMatchObject({
			ok: true,
			text: 'Maintain billing APIs for regional retailers.'
		});
		expect(fetchFixture).toHaveBeenCalledTimes(3);
	});

	it('preserves a public-boundary failure when an optional script cannot be read safely', async () => {
		const f = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response('<script src="/posting.js"></script>'))
			.mockRejectedValueOnce(new UnsafePublicUrlError());
		vi.stubGlobal('fetch', f);
		expect(
			await fetchPageText('https://example.com/jobs/platform', undefined, 'job')
		).toMatchObject({ ok: false, code: 'blocked_url' });
		expect(f).toHaveBeenCalledTimes(2);
	});

	it('offers paste recovery when an optional script exceeds the limit and there is no description', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockResolvedValueOnce(
					new Response('<title>Careers</title><script src="/general.js"></script>')
				)
				.mockResolvedValueOnce(new Response('/* General careers information. */'.repeat(12_600)))
		);
		const reply = await fetchPageText('https://example.com/jobs/platform', undefined, 'job');
		expect(reply).toMatchObject({ ok: false, code: 'response_too_large' });
	});

	it('recovers a single structured vacancy without page chrome or company prose', async () => {
		const html = `<title>Example Careers</title><nav>Browse all jobs</nav><script type="application/ld+json">
		{"@graph":[
			{"@type":"Organization","name":"Example","description":"Build reliable tools for cloud operators."},
			{"@type":["Thing","JobPosting"],"title":"Platform Engineer","description":"<p>Build APIs in Go.</p>","hiringOrganization":{"name":"Example"}}
		]}
		</script>`;
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(html)));
		const reply = await fetchPageText('https://example.com/jobs/platform', undefined, 'job');
		expect(reply).toMatchObject({
			ok: true,
			text: 'Job title: Platform Engineer\nCompany: Example\n\nBuild APIs in Go.'
		});
	});

	it('recovers an explicit three-word qualification in structured vacancy data', () => {
		const html = `<main>Entre na sua conta</main><script type="application/ld+json">
			{"@type":"JobPosting","title":"Engenheira","description":"<p>Experiência com PostgreSQL.</p>"}
		</script>`;
		expect(readableFromHtml(html, 'job').text).toBe(
			'Job title: Engenheira\n\nExperiência com PostgreSQL.'
		);
	});

	it('does not choose between several structured vacancies', () => {
		const html = `<title>Example Careers</title><script type="application/ld+json">
		[
			{"@type":"JobPosting","title":"Engineer","description":"Build APIs in Go."},
			{"@type":"JobPosting","title":"Designer","description":"Design accessible document templates."}
		]
		</script>`;
		expect(readableFromHtml(html, 'job')).toEqual({ text: '', jobFailure: 'ambiguous_posting' });
	});

	it('rejects two structured vacancies even when the visible listing looks like a description', async () => {
		const html = `<main><h1>Engineer</h1><p>Build APIs in Go.</p><h1>Designer</h1><p>Design accessible document templates.</p></main><script type="application/ld+json">
		[{"@type":"JobPosting","title":"Engineer","description":"Build APIs in Go."},{"@type":"JobPosting","title":"Designer","description":"Design accessible document templates."}]
		</script>`;
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(html)));
		expect(
			await fetchPageText('https://example.com/jobs/engineer', undefined, 'job')
		).toMatchObject({ ok: false, code: 'ambiguous_posting' });
	});

	it('retains a clearly single visible vacancy when metadata conflicts', () => {
		const html = `<main><h1>Engineer</h1><p>Build APIs in Go.</p></main><script type="application/ld+json">
		[{"@type":"JobPosting","title":"Engineer","description":"Build APIs in Go."},{"@type":"JobPosting","title":"Designer","description":"Design accessible document templates."}]
		</script>`;
		expect(readableFromHtml(html, 'job').text).toBe('Engineer\n\nBuild APIs in Go.');
	});

	it('selects only the explicitly matching metadata ID on a known board', () => {
		const url = 'https://job-boards.greenhouse.io/studio/jobs/42';
		const html = `<main>Browse jobs</main><script type="application/ld+json">
		[{"@type":"JobPosting","title":"Engineer","url":"${url}","description":"Build APIs in Go."},{"@type":"JobPosting","title":"Designer","url":"https://job-boards.greenhouse.io/studio/jobs/43","description":"Design accessible templates."}]
		</script>`;
		expect(readableFromHtml(html, 'job', url).text).toBe(
			'Job title: Engineer\n\nBuild APIs in Go.'
		);
	});

	it('rejects known metadata pointing to a different vacancy, even when visible text is usable', async () => {
		const html = `<main><h1>Engineer</h1><p>Build APIs in Go.</p></main><script type="application/ld+json">
		{"@type":"JobPosting","title":"Designer","url":"https://job-boards.greenhouse.io/studio/jobs/43","description":"Design accessible templates."}
		</script>`;
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(new Response(null, { status: 503 }))
				.mockResolvedValue(new Response(html))
		);
		expect(
			await fetchPageText('https://job-boards.greenhouse.io/studio/jobs/42', undefined, 'job')
		).toMatchObject({ ok: false, code: 'posting_mismatch' });
	});

	it.each([
		'https://job-boards.greenhouse.io/studio',
		'https://job-boards.greenhouse.io/studio/jobs/43'
	])('rejects a wrong-vacancy redirect to %s', async (finalUrl) => {
		const response = new Response('<h1>Engineer</h1><p>Build APIs in Go.</p>');
		Object.defineProperty(response, 'url', { value: finalUrl });
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(new Response(null, { status: 503 }))
				.mockResolvedValue(response)
		);
		expect(
			await fetchPageText('https://job-boards.greenhouse.io/studio/jobs/42', undefined, 'job')
		).toMatchObject({ ok: false, code: 'posting_mismatch' });
	});

	it('allows equivalent board detail aliases and tracking params', async () => {
		const response = new Response('<h1>Engineer</h1><p>Build APIs in Go.</p>');
		Object.defineProperty(response, 'url', {
			value: 'https://job-boards.greenhouse.io/studio/jobs/42?source=careers'
		});
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(new Response(null, { status: 503 }))
				.mockResolvedValue(response)
		);
		expect(
			await fetchPageText('https://boards.greenhouse.io/studio/jobs/42', undefined, 'job')
		).toMatchObject({ ok: true });
	});

	it('uses visible posting text when structured data has no description', () => {
		const html = `<p>Desenvolva APIs em Go.</p><script type="application/ld+json">
		{"@type":"JobPosting","title":"Pessoa Desenvolvedora","description":"São Paulo | Remoto | Inscreva-se"}
		</script>
		<script type="application/ld+json">{bad-json}</script>`;
		expect(readableFromHtml(html, 'job').text).toBe('Desenvolva APIs em Go.');
	});

	it('does not turn organization metadata into a vacancy description', () => {
		const html = `<title>Careers</title><script type="application/ld+json">
			{"@type":"Organization","name":"Example Cloud","description":"Build reliable tools for cloud operators."}
		</script>`;
		expect(readableFromHtml(html).text).toContain('Build reliable tools for cloud operators.');
		expect(readableFromHtml(html, 'job').text).toBe('Careers');
	});
});

describe('discoverAboutLinks', () => {
	it('resolves about/careers hrefs against the base URL', () => {
		const html = `
			<a href="/about">About</a>
			<a href="https://cdn.example/logo.png">Logo</a>
			<a href="/careers/openings">Careers</a>
			<a href="../company/mission">Mission</a>
		`;
		const links = discoverAboutLinks(html, 'https://acme.example/home');
		expect(links).toContain('https://acme.example/about');
		expect(links).toContain('https://acme.example/careers/openings');
		expect(links.some((u) => u.includes('mission'))).toBe(true);
		expect(links.every((u) => !u.includes('logo.png'))).toBe(true);
	});

	it('does not treat a LinkedIn company URL as an about page', () => {
		const html = `
			<a href="https://www.linkedin.com/company/cielo/">LinkedIn</a>
			<a href="/about">About</a>
			<a href="https://www.facebook.com/cielo">Facebook</a>
		`;
		const links = discoverAboutLinks(html, 'https://www.cielo.com.br/etica-e-integridade/');
		expect(links.some((u) => /linkedin\.com/i.test(u))).toBe(false);
		expect(links.some((u) => /facebook\.com/i.test(u))).toBe(false);
		expect(links).toContain('https://www.cielo.com.br/about');
	});

	it('does not discover cross-origin or invalid associated pages', () => {
		const html =
			'<a href="https://other.example/about">Other</a><a href="/about">About</a><a href="https://fixture.example:8443/careers">Unsupported</a>';
		expect(discoverAboutLinks(html, 'https://fixture.example/')).toEqual([
			'https://fixture.example/about'
		]);
	});

	it('caps results at four unique URLs', () => {
		const hrefs = ['/about', '/company', '/who-we-are', '/careers', '/jobs', '/mission'];
		const html = hrefs.map((h) => `<a href="${h}">x</a>`).join('');
		const links = discoverAboutLinks(html, 'https://acme.example/');
		expect(links).toHaveLength(4);
		expect(new Set(links).size).toBe(4);
	});
});

describe('readableFromHtml', () => {
	it('reads organization JSON-LD when the body is a JavaScript shell', () => {
		const html = `<!doctype html><html><head>
			<title>Lina: Infraestrutura Completa para Open Finance e Pagamentos</title>
			<script type="application/ld+json">
				{"@type":"Organization","name":"Lina OpenX","description":"Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.","address":{"addressLocality":"São Paulo"}}
			</script>
		</head><body><div id="root"></div></body></html>`;
		const readable = readableFromHtml(html);
		expect(readable.embedded?.name).toBe('Lina OpenX');
		expect(readable.embedded?.locality).toBe('São Paulo');
		expect(readable.text).toMatch(/Open Finance/);
		expect(readable.text.length).toBeGreaterThan(80);
	});

	it('pulls a sentence out of a client bundle', () => {
		const source = `const x="Somos a ponte que conecta empresas ao universo de oportunidades do Open Finance.";`;
		expect(proseFromModule(source)).toMatch(/Open Finance/);
	});
});

describe('isSocialProfileUrl', () => {
	it('treats a LinkedIn company URL as a social profile', () => {
		expect(isSocialProfileUrl('https://www.linkedin.com/company/lina')).toBe(true);
		expect(isSocialProfileUrl('https://linaopenx.com.br/quem-somos')).toBe(false);
	});
});
