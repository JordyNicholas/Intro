import { describe, expect, it } from 'vitest';
import { emptyProfile } from '$lib/domain/profile';
import { anchorPostingRequirements, retrievalEvidence } from './contracts';

const first = {
	id: 'role-one',
	company: 'Studio One',
	title: 'Engineer',
	start: '2021-01',
	end: '2023',
	bullets: ['Ran staging releases.', 'Wrote runbooks.', 'Ran staging releases.']
};
const second = {
	...first,
	id: 'role-two',
	company: 'Studio Two',
	bullets: ['Ran staging releases.']
};

describe('retrieval evidence references', () => {
	it('keeps IDs and revisions as rows and bullets move, not their display paths', async () => {
		const profile = emptyProfile({ id: 'profile-1', experience: [first, second] });
		const before = await retrievalEvidence(profile);
		const after = await retrievalEvidence({
			...profile,
			experience: [second, { ...first, bullets: first.bullets.slice(1) }]
		});
		const pair = (items: typeof before) =>
			Object.fromEntries(items.map(({ id, revision }) => [id, revision]));
		expect(pair(before)).toEqual(pair(after));
		expect(before.find(({ owner }) => owner?.id === first.id)?.source.ref.path).toBe(
			'experience[0].title'
		);
		expect(after.find(({ owner }) => owner?.id === first.id)?.source.ref.path).toBe(
			'experience[1].title'
		);
		const copies = before.filter(({ text }) => text === first.bullets[0]);
		expect(copies).toHaveLength(2);
		expect(new Set(copies.map(({ id }) => id)).size).toBe(2);
	});

	it('makes role date and title edits invalidate evidence revisions without reassigning ownership', async () => {
		const profile = emptyProfile({ id: 'profile-1', experience: [first] });
		const before = await retrievalEvidence(profile);
		const after = await retrievalEvidence({
			...profile,
			experience: [{ ...first, start: '2021-02', title: 'Senior Engineer' }]
		});
		expect(after.map(({ id }) => id)).toEqual(before.map(({ id }) => id));
		expect(after.every((item, index) => item.revision !== before[index]?.revision)).toBe(true);
		expect(after[0]?.owner).toMatchObject({ id: first.id, start: '2021-02', end: '2023' });
	});

	it('excludes raw imports, contact fields and ambiguous owners without dropping unowned skills', async () => {
		const profile = emptyProfile({
			id: 'profile-1',
			experience: [first, { ...second, id: first.id }],
			skills: ['SQL'],
			identity: { email: 'private@example.com', phone: '+1 555 0100' },
			rawSources: [
				{
					kind: 'pdf',
					label: 'sample.pdf',
					capturedAt: '2026-12-07',
					excerpt: 'Alternate date: 2020.'
				}
			]
		});
		const items = await retrievalEvidence(profile);
		expect(items.map(({ text }) => text)).toEqual(['SQL']);
		expect(items[0]?.source.kind).toBe('profile');
		const otherProfile = await retrievalEvidence({ ...profile, id: 'profile-2' });
		expect(otherProfile[0]?.id).not.toBe(items[0]?.id);
	});
});

describe('posting requirement references', () => {
	const quote = '0–5 anos de experiência.';
	const input = { quote, start: 0, end: quote.length, priority: 'required' as const };

	it('retains literal wording and deduplicates repeated quotes while retaining both locations', async () => {
		const source = { id: 'job-1', text: `${quote}\n${quote}` };
		const later = { ...input, start: quote.length + 1, end: source.text.length };
		const first = await anchorPostingRequirements(source, [later, input, input]);
		const second = await anchorPostingRequirements(source, [input, later]);
		expect(first).toEqual(second);
		expect(first).toMatchObject({
			rejected: [],
			requirements: [
				{
					quote,
					priority: 'required',
					source: { kind: 'posting', id: source.id },
					ranges: [
						{ start: input.start, end: input.end },
						{ start: later.start, end: later.end }
					]
				}
			]
		});
	});

	it('rejects competing classifications for the same occurrence, not separate occurrences', async () => {
		const source = { id: 'job-1', text: `${quote}\n${quote}` };
		const later = {
			...input,
			start: quote.length + 1,
			end: source.text.length,
			priority: 'preferred' as const
		};
		const ambiguous = await anchorPostingRequirements(source, [
			input,
			{ ...input, priority: 'context' },
			later
		]);
		expect(ambiguous.rejected).toEqual([0, 1]);
		expect(ambiguous.requirements.map(({ priority }) => priority)).toEqual(['preferred']);
		const distinct = await anchorPostingRequirements(source, [input, later]);
		expect(distinct.rejected).toEqual([]);
		expect(distinct.requirements.map(({ priority }) => priority)).toEqual([
			'required',
			'preferred'
		]);
	});

	it('rejects altered or unanchored text, and versions the source independently from the requirement', async () => {
		const source = { id: 'job-1', text: quote };
		const { requirements, rejected } = await anchorPostingRequirements(source, [
			input,
			{ ...input, quote: '0–5 years of experience.' },
			{ ...input, start: -1 },
			{ ...input, end: input.end + 1 },
			{ ...input, start: 0.5 }
		]);
		expect(rejected).toEqual([1, 2, 3, 4]);
		const [original] = requirements;
		const next = await anchorPostingRequirements({ ...source, text: '😀 ' + quote }, [
			{ ...input, start: 3, end: input.end + 3 }
		]);
		expect(next.requirements[0]?.id).toBe(original?.id);
		expect(next.requirements[0]?.source.revision).not.toBe(original?.source.revision);
	});
});
