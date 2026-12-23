import { expect, it } from 'vitest';
import { emptyProfile, type ExperienceItem } from '$lib/domain/profile';
import { retrievalEvidence } from '$lib/retrieval/contracts';
import { mergeProfiles } from './merge';
import { parseStoredProfile } from './slots';
import { attachDatedRoleOrigins, bindDatedRoleOrigin, verifiedRoleOrigin } from './document-origin';
import { candidateHistory } from '$lib/cv/tailor-schema';
import type { CvRoleCandidate } from './cv-layout-roles';

const revision = 'a'.repeat(64);
const first: CvRoleCandidate = {
	company: 'Example Studio',
	title: 'Platform Engineer',
	start: '2023',
	end: '2024',
	bullets: ['Built a TypeScript service', 'Automated a release'],
	source: { companyAndDates: 'p1:l2', title: 'p1:l3', bullets: ['p1:l4', 'p1:l5'] }
};
const second: CvRoleCandidate = {
	company: 'Example Studio',
	title: 'Systems Analyst',
	start: '2021',
	end: '2022',
	bullets: ['Reviewed reports'],
	source: { companyAndDates: 'p1:l6', title: 'p1:l7', bullets: ['p1:l8'] }
};

async function role(id: string, candidate = first): Promise<ExperienceItem> {
	const { source: _source, ...fields } = candidate;
	const value = { id, ...fields };
	return { ...value, documentOrigin: await bindDatedRoleOrigin(value, candidate, 'pdf', revision) };
}

it('retains the original role ownership across save, reorder and re-import, without exposing document data to candidate history', async () => {
	const profile = emptyProfile({ experience: [await role('first'), await role('second', second)] });
	const parsed = parseStoredProfile(JSON.stringify(profile))!;
	const reimport = emptyProfile({
		experience: [await role('new'), await role('new-second', second)]
	});
	const merged = mergeProfiles(parsed, reimport);
	const initial = await retrievalEvidence(merged);
	const reordered = await retrievalEvidence({
		...merged,
		experience: [...merged.experience].reverse()
	});
	const expected = {
		'Built a TypeScript service': ['first', 'p1:l4'],
		'Reviewed reports': ['second', 'p1:l8']
	};
	for (const [text, [owner, line]] of Object.entries(expected)) {
		const value = initial.find((v) => v.text === text)!;
		expect(value.owner?.id).toBe(owner);
		expect(value.source.document).toEqual({
			reader: 'dated-role-layout-v1',
			kind: 'pdf',
			documentRevision: revision,
			line
		});
		expect(reordered.find((v) => v.id === value.id)?.revision).toBe(value.revision);
	}
	expect(JSON.stringify(candidateHistory(merged))).not.toMatch(/dated-role-layout-v1|p1:l|a{64}/);
});

it('does not claim a source line after role edits, ID reassignment, or altered origin', async () => {
	const imported = await role('original');
	expect(await verifiedRoleOrigin(imported)).toBeDefined();
	for (const changed of [
		{ ...imported, id: 'other' },
		{ ...imported, title: 'New title' },
		{ ...imported, company: 'Other company' },
		{ ...imported, start: '2022' },
		{ ...imported, end: '2025' },
		{ ...imported, location: 'Elsewhere' },
		{ ...imported, bullets: ['Rewritten bullet', ...imported.bullets.slice(1)] },
		{ ...imported, bullets: [...imported.bullets].reverse() },
		{
			...imported,
			documentOrigin: { ...imported.documentOrigin!, documentRevision: 'b'.repeat(64) }
		},
		{ ...imported, documentOrigin: { ...imported.documentOrigin!, bullets: ['p1:l40', 'p1:l41'] } }
	]) {
		expect(await verifiedRoleOrigin(changed)).toBeUndefined();
		const items = await retrievalEvidence(emptyProfile({ experience: [changed] }));
		expect(items.length).toBeGreaterThan(0);
		expect(items.every(({ source }) => !source.document)).toBe(true);
	}
});

it('keeps legacy/malformed records usable and rejects duplicate owners and ambiguous repeated bullets', async () => {
	const imported = await role('original');
	const malformed = {
		...imported,
		documentOrigin: { ...imported.documentOrigin, bullets: ['http://private.example'] }
	};
	const parsed = parseStoredProfile(
		JSON.stringify(emptyProfile({ experience: [malformed as ExperienceItem] }))
	)!;
	expect(parsed.experience[0]?.documentOrigin).toBeUndefined();
	expect(parsed.experience[0]?.bullets).toEqual(imported.bullets);
	expect(
		await retrievalEvidence(emptyProfile({ experience: [imported, { ...imported }] }))
	).toEqual([]);
	const repeated = await role('duplicate-bullets', {
		...first,
		bullets: [first.bullets[0]!, first.bullets[0]!]
	});
	const values = await retrievalEvidence(emptyProfile({ experience: [repeated] }));
	expect(values.filter(({ field }) => field === 'bullets')).toHaveLength(1);
	expect(values.find(({ field }) => field === 'bullets')?.source.document).toBeUndefined();
});

it('adds origins to exact existing role mappings only when each match is unique', async () => {
	const { documentOrigin: _origin, ...original } = await role('original');
	const correct = await attachDatedRoleOrigins([original], [first, second], 'pdf', revision);
	expect(correct[0]?.id).toBe('original');
	expect(await verifiedRoleOrigin(correct[0]!)).toBeDefined();
	const ambiguous: [ExperienceItem[], CvRoleCandidate[]][] = [
		[[original], [first, first]],
		[
			[original, { ...original, id: 'repeat' }],
			[first, second]
		],
		[[{ ...original, location: 'New location' }], [first, second]],
		[[{ ...original, bullets: ['Different text'] }], [first, second]]
	];
	for (const [roles, candidates] of ambiguous) {
		const attached = await attachDatedRoleOrigins(roles, candidates, 'pdf', revision);
		expect(attached.every(({ documentOrigin }) => !documentOrigin)).toBe(true);
	}
});
