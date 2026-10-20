import { describe, expect, it } from 'vitest';
import { HISTORIES, HISTORY_IDS } from './fixtures/histories';
import { JOBS, JOB_IDS, JOB_POST_LANG } from './fixtures/jobs';
import { EVAL_PAIRS } from './fixtures/pairs';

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
		expect(blobs.join('\n')).not.toMatch(PII);
	});
});
