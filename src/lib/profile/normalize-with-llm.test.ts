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

	it('keeps parser identities, dates, and evidence attached to their original records', async () => {
		const experience = [
			{
				id: 'platform',
				company: 'Example Cloud',
				title: 'Engineer',
				start: '2022',
				end: '2024',
				bullets: ['Maintained the build system']
			},
			{
				id: 'service',
				company: 'Example Studio',
				title: 'Engineer',
				start: '2018',
				end: '2021',
				bullets: ['Reduced support time by 25%']
			}
		];
		const education = [
			{ id: 'program', school: 'Sample College', degree: 'Diploma', details: ['Robotics lab'] },
			{
				id: 'course',
				school: 'Sample Academy',
				degree: 'Certificate',
				details: ['Applied statistics']
			}
		];
		const heuristic = emptyProfile({ experience, education });
		const sourceText =
			'Example Cloud Engineer 2022–2024: Maintained the build system. Example Studio Engineer 2018–2021: Reduced support time by 25%. Sample College Diploma Robotics lab. Sample Academy Certificate Applied statistics. Skills: TypeScript.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					experience: [
						{
							company: 'Example Cloud',
							title: 'Engineer',
							start: '2018',
							bullets: ['Reduced support time by 25%']
						}
					],
					education: [
						{ school: 'Sample College', degree: 'Certificate', details: ['Applied statistics'] }
					],
					skills: ['TypeScript']
				} as T;
			}
		};
		const { profile } = await normalizeProfileWithLlm(heuristic, { sourceText, provider });
		expect(profile.experience).toEqual(experience);
		expect(profile.education).toEqual(education);
		expect(profile.skills).toEqual(['TypeScript']);
	});

	it('does not build unverified history associations when the parser finds none', async () => {
		const sourceText = 'Example Cloud supported the bootcamp. Developer at Example Studio.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return { experience: [{ company: 'Example Cloud', title: 'Developer' }] } as T;
			}
		};
		const { profile } = await normalizeProfileWithLlm(emptyProfile(), { sourceText, provider });
		expect(profile.experience).toEqual([]);
	});

	it('leaves missing applicant contact details for the person to enter', async () => {
		const heuristic = emptyProfile();
		const sourceText = 'Reference: Ana Lima, ana.lima@example.com, +1 (202) 555-0148.';
		const provider: LlmProvider = {
			id: 'noop',
			async completeJson<T>() {
				return {
					identity: {
						fullName: 'Ana Lima',
						email: 'ana.lima@example.com',
						phone: '+1 (202) 555-0148'
					}
				} as T;
			}
		};
		const { profile } = await normalizeProfileWithLlm(heuristic, { sourceText, provider });
		expect(profile.identity).toEqual(heuristic.identity);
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
