import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, errors, type Browser } from '@playwright/test';
import { expect, it, vi } from 'vitest';
import { POST } from '../../../routes/api/job/ingest/+server';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { hasJobDescriptionEvidence } from '$lib/job/description-evidence';
import { extractJobFromText } from '$lib/job/extract';
import { fetchPageText } from '$lib/job/fetch-page';
import { round, summarize, warmRuns } from './performance-metrics';
const fixtureNetwork = vi.hoisted(() => ({ origin: '' }));
vi.mock('$lib/job/public-http', async (original) => ({
	...(await original<typeof import('$lib/job/public-http')>()),
	// The benchmark owns this server and never uses real network destinations.
	validatePublicUrl: (input: string) => {
		const url = new URL(input);
		if (url.origin !== fixtureNetwork.origin) throw new Error('Not a fixture origin');
		return url;
	},
	publicFetch: (input: string, options: { signal: AbortSignal; accept: string }) => {
		if (new URL(input).origin !== fixtureNetwork.origin) throw new Error('Not a fixture origin');
		return fetch(input, {
			signal: options.signal,
			redirect: 'error',
			headers: { accept: options.accept }
		});
	}
}));

const title = 'Platform Engineer';
const required = ['Experience with PostgreSQL operations.', 'Maintain reliable Go services.'];
const slugTitle = 'Senior Platform Engineer';
const ptTitle = 'Engenheira de dados';
const ptRequired = ['Experiência com SQL em produção.', 'Manter pipelines de dados.'];
const statusText = 'Browse all jobs';
const enBody =
	'<h2>Requirements</h2><ul>' + required.map((s) => `<li>${s}</li>`).join('') + '</ul>';
const ptBody =
	'<h2>Requisitos</h2><ul>' + ptRequired.map((s) => `<li>${s}</li>`).join('') + '</ul>';
const main = (role: string, body: string) => `<main><h1>${role}</h1>${body}</main>`;
const jsonLd = (...postings: object[]) =>
	`<script type="application/ld+json">${JSON.stringify(postings)}</script>`;
const posting = { '@type': 'JobPosting', title, description: enBody };
const latencyBoundMs = 2_000;
const renderWaitMs = 300;
const fixtureVersion = 'intro-url-intake-v2';

// Opaque IDs keep the page itself responsible for the role title. The
// title-only control separately checks the route's existing slug recovery.
const fixtures = [
	{
		path: '/11',
		name: 'structured-en',
		html: `<main>${statusText}</main>${jsonLd(posting)}`,
		title,
		required,
		http: 'exact',
		browser: 'no_description'
	},
	{
		path: '/12',
		name: 'visible-pt',
		html: main(ptTitle, ptBody),
		title: ptTitle,
		required: ptRequired,
		http: 'exact',
		browser: 'exact'
	},
	{
		path: '/13',
		name: 'conflicting-metadata',
		html:
			main(title, enBody) +
			jsonLd(posting, {
				...posting,
				title: 'Different Engineer',
				description: '<p>Build reports in Ruby.</p>'
			}),
		title,
		required,
		http: 'exact',
		browser: 'exact'
	},
	{
		path: '/18',
		name: 'ambiguous-visible-listing',
		html:
			main(
				title,
				enBody + '<h1>Different Engineer</h1><h2>Requirements</h2><p>Build reports in Ruby.</p>'
			) +
			jsonLd(posting, {
				...posting,
				title: 'Different Engineer',
				description: '<p>Build reports in Ruby.</p>'
			}),
		title,
		required,
		http: 'ambiguous_posting',
		browser: 'mapping_mismatch',
		paste: true
	},
	{
		path: '/14',
		name: 'rendered-en',
		html: `<main>${statusText}</main><script src="/render.js"></script>`,
		title,
		required,
		http: 'no_description',
		browser: 'exact',
		assets: ['/render.js', '/job-data.json'],
		waits: true,
		paste: true
	},
	{
		path: '/15',
		name: 'bundled-prose',
		html: main(title, '<h2>Requirements</h2><ul></ul>') + '<script src="/bundled.js"></script>',
		title,
		required,
		http: 'exact',
		browser: 'exact',
		assets: ['/bundled.js']
	},
	{
		path: '/jobs/senior-platform-engineer',
		name: 'title-only',
		html: main(slugTitle, '<p>Apply now</p>'),
		title: slugTitle,
		required,
		http: 'no_description',
		browser: 'no_description',
		paste: true
	},
	{
		path: '/16',
		name: 'http-403',
		status: 403,
		html: '<main>Access blocked</main>',
		title,
		required,
		http: 'fetch_failed',
		browser: 'http_403',
		paste: true
	},
	{
		path: '/17',
		name: 'render-not-ready',
		html: `<main>${statusText}</main>`,
		title,
		required,
		http: 'no_description',
		browser: 'render_timeout',
		waits: true,
		paste: true
	}
] as const;
type Fixture = (typeof fixtures)[number];
const renderCode = `fetch('/job-data.json').then(r => r.json()).then(({html}) => {
	document.querySelector('main').innerHTML = html;
	document.querySelector('main').dataset.ready = 'true';
});`;
const payload = JSON.stringify({ html: `<h1>${title}</h1>${enBody}` });
const bundled = `for (const text of ${JSON.stringify(required)}) {
	const item = document.createElement('li');
	item.textContent = text;
	document.querySelector('main ul').append(item);
}`;
const assets = new Map([
	['/render.js', { body: renderCode, type: 'text/javascript' }],
	['/job-data.json', { body: payload, type: 'application/json' }],
	['/bundled.js', { body: bundled, type: 'text/javascript' }]
]);
type Acquired =
	| { outcome: 'read'; httpStatus?: number; text: string }
	| { outcome: string; httpStatus?: number; text?: undefined };

function assess(acquired: Acquired, fixture: Fixture, url: string) {
	if (acquired.text === undefined)
		return {
			acquisition: acquired.outcome,
			httpStatus: acquired.httpStatus,
			result: acquired.outcome,
			roleExact: false,
			missing: [...fixture.required],
			extra: []
		};
	const complete = hasJobDescriptionEvidence(acquired.text);
	const job = extractJobFromText(acquired.text, { source: 'url', url });
	const actual = complete ? deriveApplicationJobSpec(job).mustHave : [];
	const missing = fixture.required.filter((s) => !actual.includes(s));
	const extra = actual.filter((s) => !(fixture.required as readonly string[]).includes(s));
	const roleExact = job.jobTitle === fixture.title;
	return {
		acquisition: acquired.outcome,
		httpStatus: acquired.httpStatus,
		result: !complete
			? 'no_description'
			: roleExact && !missing.length && !extra.length
				? 'exact'
				: 'mapping_mismatch',
		roleExact,
		missing,
		extra
	};
}

async function readHttp(url: string): Promise<Acquired> {
	const read = await fetchPageText(url, latencyBoundMs, 'job');
	return read.ok ? { outcome: 'read', text: read.text } : { outcome: read.code };
}

async function readBrowser(browser: Browser, origin: string, fixture: Fixture): Promise<Acquired> {
	const context = await browser.newContext({ serviceWorkers: 'block' });
	try {
		const permitted = new Set(
			[fixture.path, ...('assets' in fixture ? fixture.assets : [])].map((path) => origin + path)
		);
		await context.route('**/*', (route) =>
			permitted.has(route.request().url()) ? route.continue() : route.abort()
		);
		const page = await context.newPage();
		let response;
		try {
			response = await page.goto(origin + fixture.path, {
				waitUntil: 'domcontentloaded',
				timeout: latencyBoundMs
			});
		} catch (error) {
			if (error instanceof errors.TimeoutError) return { outcome: 'navigation_timeout' };
			throw error;
		}
		if (!response?.ok())
			return { outcome: `http_${response?.status() ?? 'missing'}`, httpStatus: response?.status() };
		const content = page.locator('main');
		try {
			if ('waits' in fixture)
				await page.locator('main[data-ready="true"]').waitFor({ timeout: renderWaitMs });
			return {
				outcome: 'read',
				httpStatus: response.status(),
				text: await content.innerText({ timeout: renderWaitMs })
			};
		} catch (error) {
			if (error instanceof errors.TimeoutError)
				return { outcome: 'render_timeout', httpStatus: response.status() };
			throw error;
		}
	} finally {
		await context.close();
	}
}

function ingest(url: string, text?: string) {
	const request = new Request('http://localhost/api/job/ingest', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ url, text, assist: false })
	});
	return POST({ request } as Parameters<typeof POST>[0]);
}

it('compares the shipped HTTP reader and a bounded Chromium comparator on loopback fixtures', async () => {
	const server = createServer((req, res) => {
		const fixture = fixtures.find(({ path }) => path === req.url);
		const asset = assets.get(req.url ?? '');
		res.setHeader('Content-Type', asset?.type ?? 'text/html; charset=utf-8');
		res.setHeader('Cache-Control', 'no-store');
		res.statusCode = fixture ? ('status' in fixture ? fixture.status : 200) : asset ? 200 : 404;
		res.end(fixture ? '<!doctype html><meta charset="utf-8">' + fixture.html : asset?.body);
	});
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', resolve);
	});
	const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	fixtureNetwork.origin = origin;
	let browser: Browser | undefined;
	try {
		const started = performance.now();
		const active = (browser = await chromium.launch({
			executablePath: process.env.INTRO_JOB_BENCH_CHROMIUM || undefined
		}));
		process.stdout.write(
			`${JSON.stringify({ kind: 'job-url-environment', fixtureVersion, chromium: active.version(), node: process.version, platform: process.platform, arch: process.arch, launchMs: round(performance.now() - started) })}\n`
		);
		for (const fixture of fixtures) {
			const url = origin + fixture.path;
			for (const [method, read] of [
				['http', () => readHttp(url)],
				['browser', () => readBrowser(active, origin, fixture)]
			] as const) {
				const samples: number[] = [];
				let score;
				for (let repeat = 0; repeat <= warmRuns; repeat++) {
					const start = performance.now();
					score = assess(await read(), fixture, url);
					samples.push(performance.now() - start);
					expect(score.result, `${fixture.name}/${method}: ${JSON.stringify(score)}`).toBe(
						fixture[method]
					);
				}
				process.stdout.write(
					`${JSON.stringify({ kind: 'job-url-sample', fixture: fixture.name, method, ...score, firstMs: round(samples[0]!), warmRuns, warmMs: summarize(samples.slice(1)) })}\n`
				);
			}
			if ('paste' in fixture) {
				const start = performance.now();
				const response = await ingest(
					url,
					[`Job title: ${fixture.title}`, 'Requirements', ...required].join('\n')
				);
				const value = await response.json();
				expect(response.status).toBe(200);
				expect(value).toMatchObject({
					outcome: {
						source: 'paste_fallback',
						assistance: 'off',
						fetchFailure:
							'status' in fixture
								? 'fetch_failed'
								: fixture.http === 'ambiguous_posting'
									? 'ambiguous_posting'
									: 'empty_text'
					},
					job: { source: 'paste', url, jobTitle: fixture.title }
				});
				expect(deriveApplicationJobSpec(value.job).mustHave).toEqual(required);
				process.stdout.write(
					`${JSON.stringify({ kind: 'job-url-paste-recovery', fixture: fixture.name, ...value.outcome, exact: true, elapsedMs: round(performance.now() - start) })}\n`
				);
			}
		}
		const titleOnly = await ingest(origin + '/jobs/senior-platform-engineer');
		expect(await titleOnly.json()).toMatchObject({
			outcome: { source: 'url_title', fetchFailure: 'empty_text' },
			job: { jobTitle: slugTitle, rawText: '' }
		});
	} finally {
		try {
			await browser?.close();
		} finally {
			server.closeAllConnections();
			await new Promise<void>((resolve, reject) =>
				server.close((error) => (error ? reject(error) : resolve()))
			);
		}
	}
}, 90_000);
