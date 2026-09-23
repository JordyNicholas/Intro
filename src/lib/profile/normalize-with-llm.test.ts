import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { normalizeProfileWithLlm } from './normalize-with-llm';
import type { LlmProvider } from '$lib/domain/ai-connection';

describe('normalizeProfileWithLlm', () => {
	it('keeps grounded LLM fields and drops invented ones', async () => {
		const sourceText = 'Jane Doe worked at Acme as Engineer. Skills: TypeScript.';
		const heuristic = emptyProfile({
			identity: { fullName: 'Jane Doe' },
			experience: [
				{
					id: '1',
					company: 'Acme',
					title: 'Engineer',
					bullets: []
				}
			],
			skills: ['TypeScript']
		});

		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					identity: { fullName: 'Jane Doe', headline: 'Invented title' },
					experience: [
						{ company: 'Acme', title: 'Engineer', bullets: ['Built things at Acme'] },
						{ company: 'FakeCorp', title: 'CEO', bullets: [] }
					],
					education: [],
					skills: ['TypeScript', 'MadeUpLang']
				} as T;
			}
		};

		const { profile, via } = await normalizeProfileWithLlm(heuristic, {
			sourceText,
			provider
		});
		expect(via).toBe('llm');
		expect(profile.identity.fullName).toBe('Jane Doe');
		expect(profile.identity.headline).toBeUndefined();
		expect(profile.experience.every((e) => e.company !== 'FakeCorp')).toBe(true);
		expect(profile.skills).toContain('TypeScript');
		expect(profile.skills).not.toContain('MadeUpLang');
	});

	it('falls back to heuristic when provider throws', async () => {
		const heuristic = emptyProfile({ identity: { fullName: 'Pat' } });
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>(): Promise<T> {
				throw new Error('boom');
			}
		};
		const { profile, via } = await normalizeProfileWithLlm(heuristic, {
			sourceText: 'Pat',
			provider
		});
		expect(via).toBe('deterministic');
		expect(profile.identity.fullName).toBe('Pat');
	});
});
