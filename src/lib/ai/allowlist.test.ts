import { describe, expect, it } from 'vitest';
import { allowlistFromProfileJobFacts, textLooksGrounded } from './allowlist';
import type { CompanyFact, JobTarget } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';

const job: JobTarget = {
	source: 'paste',
	rawText: 'Acme Cloud is hiring a Platform Engineer in Remote.',
	companyName: 'Acme Cloud',
	jobTitle: 'Platform Engineer',
	location: 'Remote',
	keywords: ['platform', 'cloud']
};

describe('allowlistFromProfileJobFacts', () => {
	it('includes profile, job, and approved facts only', () => {
		const profile = emptyProfile({
			identity: { fullName: 'Jane Doe', headline: 'Engineer' },
			experience: [
				{
					id: '1',
					company: 'Acme Cloud',
					title: 'SWE',
					bullets: ['Shipped the billing API']
				}
			],
			skills: ['TypeScript']
		});
		const approved: CompanyFact[] = [
			{
				id: 'f1',
				claim: 'Acme Cloud builds data platforms.',
				sourceType: 'job_post',
				status: 'approved'
			}
		];
		const list = allowlistFromProfileJobFacts({
			profile,
			job,
			approvedFacts: approved
		});
		expect(list).toContain('Jane Doe');
		expect(list).toContain('Acme Cloud');
		expect(list).toContain('Platform Engineer');
		expect(list).toContain('platform');
		expect(list).toContain('cloud');
		expect(list).toContain('Shipped the billing API');
		expect(list).toContain('Acme Cloud builds data platforms.');
		expect(list).not.toContain('Mars colony');
		expect(list.some((item) => item.includes(job.rawText) && item.length > 40)).toBe(false);
	});
});

describe('textLooksGrounded', () => {
	const allowlist = ['Acme Cloud', 'Platform Engineer', 'TypeScript', 'billing API'];

	it('accepts text that reuses allowlist phrases', () => {
		expect(
			textLooksGrounded('I used TypeScript at Acme Cloud on the billing API.', allowlist)
		).toBe(true);
	});

	it('rejects long invented claims with years when nothing matches', () => {
		expect(
			textLooksGrounded(
				'Led a confidential Mars colony program in 2019 with classified orbital metrics.',
				allowlist
			)
		).toBe(false);
	});

	it('rejects long text that only drops one allowlist name', () => {
		expect(
			textLooksGrounded(
				'At Acme Cloud I single-handedly invented cold fusion reactors and quantum teleportation hubs across seventeen galaxies with unprecedented classified yields.',
				allowlist
			)
		).toBe(false);
	});

	it('is permissive when allowlist is empty', () => {
		expect(textLooksGrounded('Anything goes without an allowlist.', [])).toBe(true);
	});
});
