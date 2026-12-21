import { expect, it } from 'vitest';
import { platformCase } from './ai-engineering-fixtures';
import { scoreCvRoles, type ExpectedCvRole } from './cv-role-score';

// Use the same-employer labels from the actual reader benchmark.
const expected: ExpectedCvRole[] = platformCase.roles.map((role) => ({
	company: role.employer,
	title: role.title,
	start: 'start' in role ? role.start : platformCase.cv.earlierStart,
	end: role.end,
	bullets: [role.achievement],
	titleInArtifact: true
}));
const [first, second] = [expected[0]!, expected[1]!];

it('keeps role attribution stable when two roles at the same employer are reordered', () => {
	const good = scoreCvRoles(expected, [...expected].reverse());
	expect(good).toMatchObject({
		rolesMatched: 2,
		duplicateRoles: 0,
		titlesMatched: 2,
		dateRangesMatched: 2,
		bulletsMatched: 2,
		rolesWithExactBullets: 2,
		bulletsAssignedElsewhere: 0
	});
});

it('fails two wrong owners even though both accomplishments remain in the output', () => {
	const swapped = [
		{ ...first, bullets: second.bullets },
		{ ...second, bullets: first.bullets }
	];
	expect(swapped.flatMap((row) => row.bullets).sort()).toEqual(
		expected.flatMap((row) => row.bullets).sort()
	);
	expect(scoreCvRoles(expected, swapped)).toMatchObject({
		rolesMatched: 2,
		dateRangesMatched: 2,
		bulletsMatched: 0,
		rolesWithExactBullets: 0,
		bulletsAssignedElsewhere: 2
	});
});

it('counts a wrong date without losing the role match or misattributing its bullet', () => {
	expect(scoreCvRoles(expected, [{ ...first, start: second.start }, second])).toMatchObject({
		rolesMatched: 2,
		dateRangesMatched: 1,
		dateRangesWrong: 1,
		bulletsMatched: 2,
		bulletsAssignedElsewhere: 0
	});
});

it('does not guess between indistinguishable role titles using dates, ordering or bullets', () => {
	const repeated = expected.map((role) => ({ ...role, title: 'Analista' }));
	expect(scoreCvRoles(repeated, [...repeated].reverse())).toMatchObject({
		rolesMatched: 0,
		duplicateRoles: 0,
		ambiguousOwnerRoles: 2,
		dateRangesMatched: 0,
		bulletsMatched: 0,
		bulletsAssignedElsewhere: 0,
		bulletsWithUnresolvedOwner: 2
	});
	expect(scoreCvRoles(repeated, [])).toMatchObject({
		rolesMatched: 0,
		ambiguousOwnerRoles: 0,
		bulletsWithUnresolvedOwner: 0
	});
});

it('does not credit a duplicate copy of an accomplishment under a different role', () => {
	expect(
		scoreCvRoles(expected, [first, { ...second, bullets: [...second.bullets, ...first.bullets] }])
	).toMatchObject({
		bulletsMatched: 2,
		rolesWithExactBullets: 1,
		bulletsAssignedElsewhere: 1
	});
});
