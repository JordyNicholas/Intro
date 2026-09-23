import { describe, expect, it } from 'vitest';
import type { LlmProvider } from '$lib/domain/ai-connection';
import type { JobTarget } from '$lib/domain/application';
import { extractJobWithLlm } from './extract-with-llm';

function sampleJob(overrides: Partial<JobTarget> = {}): JobTarget {
	return {
		source: 'paste',
		companyName: 'Acme Corp',
		jobTitle: 'Staff Engineer',
		location: 'Remote',
		keywords: ['TypeScript'],
		rawText:
			'Acme Corp is hiring a Staff Engineer in Remote. Must know TypeScript and systems design.',
		url: 'https://example.com/jobs/1',
		...overrides
	};
}

describe('extractJobWithLlm', () => {
	it('keeps grounded LLM fields and drops invented ones', async () => {
		const heuristic = sampleJob();
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					companyName: 'Acme Corp',
					jobTitle: 'Staff Engineer',
					location: 'Atlantis',
					keywords: ['TypeScript', 'InventedSkill'],
					proposedFacts: [
						{ claim: 'Acme Corp is hiring a Staff Engineer', sourceType: 'job_post' },
						{ claim: 'We invented a moon base', sourceType: 'job_post' }
					]
				} as T;
			}
		};

		const { job, facts, via } = await extractJobWithLlm(heuristic, {
			provider,
			source: 'paste'
		});
		expect(via).toBe('llm');
		expect(job.companyName).toBe('Acme Corp');
		expect(job.jobTitle).toBe('Staff Engineer');
		expect(job.location).toBe('Remote');
		expect(job.keywords).toContain('TypeScript');
		expect(job.keywords).not.toContain('InventedSkill');
		expect(facts.some((f) => f.claim.includes('Acme Corp'))).toBe(true);
		expect(facts.every((f) => !f.claim.includes('moon base'))).toBe(true);
	});

	it('falls back to heuristic when provider throws', async () => {
		const heuristic = sampleJob({ jobTitle: 'Backend Dev' });
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(): Promise<T> {
				throw new Error('boom');
			}
		};
		const { job, via } = await extractJobWithLlm(heuristic, {
			provider,
			source: 'url',
			url: heuristic.url
		});
		expect(via).toBe('deterministic');
		expect(job.jobTitle).toBe('Backend Dev');
	});
});
