import { describe, expect, it } from 'vitest';
import { postingIdentity, postingRedirectMismatch } from './posting-identity';

const uuid = '87b3ab76-0efd-4b4c-a00e-f9e39981999e';
describe('known vacancy identity', () => {
	it.each([
		[
			'https://boards.greenhouse.io/acme/jobs/42',
			'https://job-boards.greenhouse.io/acme/jobs/42?gh_src=other'
		],
		[`https://jobs.lever.co/acme/${uuid}`, `https://jobs.lever.co/acme/${uuid}/apply`],
		[
			`https://jobs.ashbyhq.com/acme/${uuid}/`,
			`https://jobs.ashbyhq.com/acme/${uuid}?utm_source=test`
		],
		[
			'https://hp.wd5.myworkdayjobs.com/en-US/ExternalCareerSite/job/Brazil/Software-Engineer_1234-1',
			'https://hp.wd5.myworkdayjobs.com/pt-BR/externalcareersite/job/Brasil/Engenheira_1234-1'
		],
		[
			'https://careers.deere.com/careers/job/137484056447',
			'https://careers.deere.com/careers/job/137484056447?lang=pt'
		],
		['https://www.linkedin.com/jobs/view/engineer-12345', 'https://linkedin.com/jobs/view/12345']
	])('preserves identity across equivalent URLs (%s)', (a, b) => {
		expect(postingIdentity(a)).toBeDefined();
		expect(postingIdentity(a)).toEqual(postingIdentity(b));
		expect(postingRedirectMismatch(a, b)).toBe(false);
	});
	it.each([
		[
			'https://job-boards.greenhouse.io/acme/jobs/42',
			'https://job-boards.greenhouse.io/different/jobs/42'
		],
		[
			'https://job-boards.greenhouse.io/acme/jobs/42',
			'https://job-boards.eu.greenhouse.io/acme/jobs/42'
		],
		[`https://jobs.lever.co/acme/${uuid}`, `https://jobs.eu.lever.co/acme/${uuid}`],
		['https://careers.deere.com/careers/job/137484056447', 'https://careers.deere.com/careers'],
		['https://www.linkedin.com/jobs/view/12345', 'https://www.linkedin.com/login'],
		[
			'https://hp.wd5.myworkdayjobs.com/en-US/ExternalCareerSite/job/Brazil/Software-Engineer_1234-1',
			'https://hp.wd5.myworkdayjobs.com/en-US/DifferentSite/job/Brazil/Software-Engineer_1234-1'
		]
	])('rejects a different listing or tenant (%s)', (a, b) =>
		expect(postingRedirectMismatch(a, b)).toBe(true)
	);
	it('does not trust lookalike hosts or infer generic IDs', () => {
		expect(
			postingIdentity('https://job-boards.greenhouse.io.example.com/acme/jobs/42')
		).toBeUndefined();
		expect(postingIdentity('https://example.com/jobs/42')).toBeUndefined();
		expect(
			postingRedirectMismatch('https://example.com/jobs/42', 'https://example.com/jobs/43')
		).toBe(false);
	});
});
