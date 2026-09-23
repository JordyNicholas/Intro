import { describe, expect, it } from 'vitest';
import { emptyProfile, cryptoRandomId } from '$lib/domain/profile';
import { mergeProfiles, profileLooksReady } from './merge';

describe('mergeProfiles', () => {
	it('merges complementary sources without wiping the base', () => {
		const base = emptyProfile({
			identity: { fullName: 'Ada Lovelace', email: 'ada@example.com' },
			experience: [
				{
					id: cryptoRandomId(),
					company: 'Analytical Engines',
					title: 'Mathematician',
					bullets: ['Wrote early algorithms']
				}
			],
			skills: ['Mathematics'],
			rawSources: [{ kind: 'pdf', label: 'cv.pdf', capturedAt: '2026-01-01T00:00:00.000Z' }]
		});
		const incoming = emptyProfile({
			identity: { phone: '+1 555', headline: 'Writer' },
			skills: ['Mathematics', 'Writing'],
			rawSources: [{ kind: 'paste', label: 'linkedin', capturedAt: '2026-01-02T00:00:00.000Z' }]
		});
		const merged = mergeProfiles(base, incoming);
		expect(merged.identity.fullName).toBe('Ada Lovelace');
		expect(merged.identity.phone).toBe('+1 555');
		expect(merged.skills).toEqual(['Mathematics', 'Writing']);
		expect(merged.rawSources).toHaveLength(2);
		expect(merged.experience).toHaveLength(1);
	});

	it('profileLooksReady requires name and work/education', () => {
		expect(profileLooksReady(null)).toBe(false);
		expect(
			profileLooksReady(
				emptyProfile({
					identity: { fullName: 'Ada' },
					experience: [
						{ id: '1', company: 'X', title: 'Y', bullets: [] }
					]
				})
			)
		).toBe(true);
	});
});
