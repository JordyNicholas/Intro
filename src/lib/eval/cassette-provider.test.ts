import { describe, expect, it, vi } from 'vitest';
import { hashPrompt } from '$lib/ai/prompts/hash';
import { createCassetteProvider, inferPromptStep } from './cassette-provider';
import type { Cassette } from './types';

const system = 'STEP: Tailor a CV for this specific application.';
const user = '{"lang":"en"}';
const promptHash = hashPrompt(system, user);

const cassette: Cassette = {
	id: 'probe',
	step: 'tailor_cv',
	promptHash,
	turns: [
		{ kind: 'json', body: { headerLines: ['A'], sections: [] } },
		{ kind: 'json', body: { headerLines: ['B'], sections: [] } }
	]
};

describe('inferPromptStep', () => {
	it('reads the STEP marker from the system prompt', () => {
		expect(inferPromptStep(system)).toBe('tailor_cv');
		expect(inferPromptStep('STEP: Build a company briefing for a job application.')).toBe(
			'brief_company'
		);
		expect(inferPromptStep('STEP: Extract an editable JobSpec from a job posting.')).toBe(
			'extract_job_spec'
		);
	});
});

describe('createCassetteProvider', () => {
	it('replays by step + promptHash and never calls fetch', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		const provider = createCassetteProvider([cassette]);
		const first = await provider.completeJson({
			messages: [
				{ role: 'system', content: system },
				{ role: 'user', content: user }
			],
			schema: {}
		});
		const second = await provider.completeJson({
			messages: [
				{ role: 'system', content: system },
				{ role: 'user', content: user },
				{ role: 'user', content: 'repair' }
			],
			schema: {}
		});
		expect(first).toEqual({ headerLines: ['A'], sections: [] });
		expect(second).toEqual({ headerLines: ['B'], sections: [] });
		expect(fetchSpy).not.toHaveBeenCalled();
		fetchSpy.mockRestore();
	});

	it('throws when the hash is unknown', async () => {
		const provider = createCassetteProvider([cassette]);
		await expect(
			provider.completeJson({
				messages: [
					{ role: 'system', content: system },
					{ role: 'user', content: '{"other":true}' }
				],
				schema: {}
			})
		).rejects.toThrow(/No cassette/);
	});
});
