import { describe, expect, it } from 'vitest';
import { emptyProfile, type ExperienceItem } from '$lib/domain/profile';
import { previewLinkedInDateReview, resolveLinkedInDateReview } from './linkedin-date-review';

const source = {
	kind: 'pdf' as const,
	label: 'LinkedIn PDF · profile.pdf',
	capturedAt: '2026-12-07T01:00:00Z'
};
const role: ExperienceItem = {
	id: 'profile-role',
	company: 'Estaleiro Ipê',
	title: 'Analista de Sistemas',
	start: '2021-01',
	end: 'atual',
	bullets: ['Kept my reviewed evidence']
};

function preview(current: ExperienceItem[], incoming: ExperienceItem[]) {
	return previewLinkedInDateReview(
		emptyProfile({ experience: current }),
		emptyProfile({ experience: incoming, rawSources: [source] }),
		'linkedin-pdf'
	);
}

describe('LinkedIn date review preview', () => {
	it('flags different months and present versus ended without changing the current role', () => {
		const incoming = {
			...role,
			id: 'imported-role',
			start: 'February 2021',
			end: '2022-12',
			bullets: ['Incoming only']
		};
		const { profile, conflicts } = preview([role], [incoming]);
		expect(profile.experience).toEqual([role]);
		expect(conflicts).toEqual([
			{
				field: 'start',
				current: { roleId: role.id, value: '2021-01' },
				incoming: { roleId: incoming.id, value: 'February 2021', source }
			},
			{
				field: 'end',
				current: { roleId: role.id, value: 'atual' },
				incoming: { roleId: incoming.id, value: '2022-12', source }
			}
		]);
	});

	it.each([
		['janeiro de 2021', 'January 2021'],
		['2021', '2021-02'],
		['2021-02-01', '2021-02'],
		['Atual', 'Present'],
		['2021-13', '2021-02'],
		['Some time in 2020', '2021-02'],
		[undefined, '2021-02']
	])('does not claim disagreement from %s and %s', (start, other) => {
		expect(
			preview([{ ...role, start }], [{ ...role, id: 'other', start: other }]).conflicts
		).toEqual([]);
	});

	it('does not guess which duplicate or partial role owns a date', () => {
		const incoming = { ...role, id: 'imported-role', start: '2021-02' };
		expect(preview([role, { ...role, id: 'repeat' }], [incoming]).conflicts).toEqual([]);
		expect(preview([role], [incoming, { ...incoming, id: 'repeat' }]).conflicts).toEqual([]);
		expect(preview([{ ...role, company: undefined }], [incoming]).conflicts).toEqual([]);
		expect(preview([role], [{ ...incoming, title: 'Coordenadora' }]).conflicts).toEqual([]);
	});

	it('does not trust a filename over the upload parser discriminator', () => {
		const { conflicts } = previewLinkedInDateReview(
			emptyProfile({ experience: [role] }),
			emptyProfile({
				experience: [{ ...role, start: '2022' }],
				rawSources: [source]
			}),
			'cv'
		);
		expect(conflicts).toEqual([]);
	});
});

describe('resolving a LinkedIn date review', () => {
	const incoming = { ...role, id: 'imported', start: '2021-02', end: '2022-12' };

	it('requires every explicit choice and changes only the selected date on the matching role', () => {
		const pending = preview([role], [incoming]);
		expect(resolveLinkedInDateReview(pending, ['linkedin'])).toBeNull();
		expect(resolveLinkedInDateReview(pending, ['linkedin', undefined])).toBeNull();
		const resolved = resolveLinkedInDateReview(pending, ['linkedin', 'current']);
		expect(resolved?.experience).toEqual([{ ...role, start: '2021-02' }]);
		expect(pending.profile.experience).toEqual([role]);
	});

	it('refuses to apply if a target row is stale or no longer unique', () => {
		const pending = preview([role], [incoming]);
		pending.profile.experience = [{ ...role, start: '2020-11' }];
		expect(resolveLinkedInDateReview(pending, ['linkedin', 'linkedin'])).toBeNull();
		pending.profile.experience = [role, role];
		expect(resolveLinkedInDateReview(pending, ['linkedin', 'linkedin'])).toBeNull();
	});
});
