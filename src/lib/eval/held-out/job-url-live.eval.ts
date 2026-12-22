import { it, expect } from 'vitest';
import { fetchPageText } from '$lib/job/fetch-page';
import { hasJobDescriptionEvidence } from '$lib/job/description-evidence';
import { extractJobFromText } from '$lib/job/extract';
import { postingIdentity } from '$lib/job/posting-identity';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';

const sources = [
	{
		source: 'Greenhouse',
		url: 'https://job-boards.greenhouse.io/dvtrading/jobs/4742955005',
		title: 'Graduate Software Engineer (DV Commodities)',
		marker: 'Python in Linux environments',
		expectedRequiredCount: 6
	},
	{
		source: 'Lever',
		url: 'https://jobs.lever.co/infinit/87b3ab76-0efd-4b4c-a00e-f9e39981999e',
		title: 'Full Stack Software Engineer',
		marker: 'Product-First',
		expectedRequiredCount: 5
	},
	{
		source: 'Ashby',
		url: 'https://jobs.ashbyhq.com/preql/8332eace-9495-481e-af90-885aff97c194/',
		title: 'Senior Software Engineer',
		marker: 'audit trails, compliance, and security'
	},
	{
		source: 'Workday',
		url: 'https://hp.wd5.myworkdayjobs.com/en-US/externalcareersite/job/Porto-Alegre-Rio-Grande-do-Sul-Brazil/Software-Systems-Engineer_UNI4917-2',
		title: 'Software Systems Engineer',
		marker: 'specific user needs or business requirements'
	},
	{
		source: 'Deere',
		url: 'https://careers.deere.com/careers/job/137484056447',
		title: 'Desenvolvedor de Software SR',
		marker: 'Advanced English'
	}
];
it.skipIf(process.env.INTRO_JOB_URL_LIVE !== '1')(
	'diagnoses the public HTTP reader',
	async () => {
		for (const fixture of sources) {
			const start = performance.now();
			const r = await fetchPageText(fixture.url, 12000, 'job');
			if (!r.ok) {
				process.stdout.write(
					JSON.stringify({
						source: fixture.source,
						result: r.code,
						message: r.message,
						ms: Math.round(performance.now() - start)
					}) + '\n'
				);
				continue;
			}
			const usable = hasJobDescriptionEvidence(r.text);
			const job = extractJobFromText(r.text, { source: 'url', url: r.finalUrl });
			const spec = usable ? deriveApplicationJobSpec(job) : null;
			process.stdout.write(
				JSON.stringify({
					source: fixture.source,
					result: usable ? 'description' : 'no_description',
					ms: Math.round(performance.now() - start),
					finalUrl: r.finalUrl,
					chars: r.text.length,
					title: r.detailFields?.jobTitle ?? job.jobTitle,
					exact: (r.detailFields?.jobTitle ?? job.jobTitle) === fixture.title,
					marker: r.text.toLowerCase().includes(fixture.marker.toLowerCase()),
					required: spec?.mustHave.length ?? 0,
					expectedRequiredCount:
						'expectedRequiredCount' in fixture ? fixture.expectedRequiredCount : undefined,
					keywordCount: spec?.keywords.length ?? 0,
					markerInRequired:
						spec?.mustHave.some((term) =>
							term.toLowerCase().includes(fixture.marker.toLowerCase())
						) ?? false,
					identityExact: postingIdentity(fixture.url) === postingIdentity(r.finalUrl),
					detailUsed: Boolean(r.detailFields),
					locationConflict: r.detailFields?.locationConflict ?? false
				}) + '\n'
			);
		}
		expect(sources).toHaveLength(5);
	},
	90000
);

// Compare only the public pages for which HTTP did not yield a description.
// New anonymous context; no login, private sessions, retries, external assets
// or non-GET requests. A constrained render failure is not a coverage claim.
it.skipIf(process.env.INTRO_JOB_URL_BROWSER !== '1')(
	'compares a bounded browser on public HTML misses',
	async () => {
		const { chromium } = await import('@playwright/test');
		const browser = await chromium.launch({
			executablePath: process.env.INTRO_JOB_BENCH_CHROMIUM || undefined
		});
		try {
			for (const fixture of sources.filter(
				({ source }) => source === 'Lever' || source === 'Workday'
			)) {
				const origin = new URL(fixture.url).origin;
				const context = await browser.newContext({ serviceWorkers: 'block' });
				let requests = 0;
				const start = performance.now();
				try {
					await context.route('**/*', (route) => {
						const request = route.request();
						return request.method() === 'GET' &&
							new URL(request.url()).origin === origin &&
							requests++ < 40
							? route.continue()
							: route.abort();
					});
					const page = await context.newPage();
					const response = await page.goto(fixture.url, {
						waitUntil: 'domcontentloaded',
						timeout: 12_000
					});
					if (!response?.ok() || postingIdentity(page.url()) !== postingIdentity(fixture.url)) {
						process.stdout.write(
							JSON.stringify({
								source: fixture.source,
								method: 'browser',
								result: 'unavailable_or_mismatch',
								status: response?.status(),
								ms: Math.round(performance.now() - start)
							}) + '\n'
						);
						continue;
					}
					const main = page.locator('main').first();
					await page
						.locator('h1,h2')
						.first()
						.waitFor({ timeout: 2500 })
						.catch(() => {});
					const text = await ((await main.count()) ? main : page.locator('body')).innerText({
						timeout: 2000
					});
					const usable = hasJobDescriptionEvidence(text);
					const job = extractJobFromText(text, { source: 'url', url: page.url() });
					const spec = usable ? deriveApplicationJobSpec(job) : null;
					process.stdout.write(
						JSON.stringify({
							source: fixture.source,
							method: 'browser',
							result: usable ? 'description' : 'no_description',
							ms: Math.round(performance.now() - start),
							title: job.jobTitle,
							exact: job.jobTitle === fixture.title,
							marker: text.toLowerCase().includes(fixture.marker.toLowerCase()),
							markerInRequired:
								spec?.mustHave.some((term) =>
									term.toLowerCase().includes(fixture.marker.toLowerCase())
								) ?? false,
							identityExact: true
						}) + '\n'
					);
				} catch (error) {
					process.stdout.write(
						JSON.stringify({
							source: fixture.source,
							method: 'browser',
							result: 'unavailable',
							ms: Math.round(performance.now() - start),
							reason: String(error).split('\n')[0]
						}) + '\n'
					);
				} finally {
					await context.close();
				}
			}
			expect(
				sources.filter(({ source }) => source === 'Lever' || source === 'Workday')
			).toHaveLength(2);
		} finally {
			await browser.close();
		}
	},
	45000
);
