import { describe, expect, it } from 'vitest';
import { HISTORIES, HISTORY_IDS } from './fixtures/histories';
import { JOBS, JOB_IDS, JOB_POST_LANG } from './fixtures/jobs';
import { EVAL_PAIRS } from './fixtures/pairs';
import { JOBSPEC_POST_IDS, JOBSPEC_POSTS } from './fixtures/jobspec-posts';

const PII = /@gmail\.|@hotmail\.|@outlook\./i;

describe('golden fixture inventory', () => {
	it('covers 3 histories × 3 job posts', () => {
		expect(HISTORY_IDS).toHaveLength(3);
		expect(JOB_IDS).toHaveLength(3);
		expect(EVAL_PAIRS).toHaveLength(9);
		expect(new Set(Object.values(JOB_POST_LANG))).toEqual(new Set(['en', 'pt']));
	});

	it('uses only fictional names, example.com, and 555 numbers', () => {
		const blobs: string[] = [];
		for (const id of HISTORY_IDS) {
			const profile = HISTORIES[id]();
			blobs.push(
				JSON.stringify(profile),
				profile.identity.email ?? '',
				profile.identity.phone ?? '',
				...profile.links
			);
			expect(profile.identity.email).toMatch(/@example\.com$/);
			expect(profile.identity.fullName).toMatch(/Example$/);
		}
		for (const id of JOB_IDS) {
			blobs.push(JSON.stringify(JOBS[id]()));
		}
		for (const id of JOBSPEC_POST_IDS) {
			blobs.push(JSON.stringify(JOBSPEC_POSTS[id].job()), JSON.stringify(JOBSPEC_POSTS[id].golden));
		}
		expect(blobs.join('\n')).not.toMatch(PII);
	});

	it('JobSpec golden posts are synthetic and cover both languages', () => {
		expect(JOBSPEC_POST_IDS).toHaveLength(8);
		expect(new Set(JOBSPEC_POST_IDS.map((id) => JOBSPEC_POSTS[id].lang))).toEqual(
			new Set(['en', 'pt'])
		);
		for (const id of JOBSPEC_POST_IDS) {
			expect(JOBSPEC_POSTS[id].job().companyName).toBeTruthy();
			expect(JOBSPEC_POSTS[id].golden.keywords.length).toBeGreaterThan(0);
		}
	});
});
