import type { Profile } from '$lib/domain/profile';

export type ScoredCvRole = Pick<
	Profile['experience'][number],
	'company' | 'title' | 'start' | 'end' | 'bullets'
>;
export type ExpectedCvRole = ScoredCvRole & { titleInArtifact: boolean };

export function normalizeCvField(value = '') {
	return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function sortedCvBullets(bullets: readonly string[]) {
	return bullets.map(normalizeCvField).sort();
}

const companyOf = (role: ScoredCvRole) => normalizeCvField(role.company);
const titleOf = (role: ScoredCvRole) => normalizeCvField(role.title);

function byCompany<T extends ScoredCvRole>(roles: readonly T[]) {
	const groups = new Map<string, T[]>();
	for (const role of roles) {
		const key = companyOf(role);
		const group = groups.get(key);
		if (group) group.push(role);
		else groups.set(key, [role]);
	}
	return groups;
}

/**
 * An eval-only oracle, not a reader or a merge heuristic. When an employer has
 * several roles, match only a unique title at that employer. Dates, bullets, and
 * row order are outputs to check, not ways to decide their own owner. If two
 * roles have the same title, report uncertainty until a reader supplies anchors.
 */
export function scoreCvRoles(expected: readonly ExpectedCvRole[], actual: readonly ScoredCvRole[]) {
	const metrics = {
		rolesMatched: 0,
		duplicateRoles: 0,
		unexpectedRoles: 0,
		ambiguousOwnerRoles: 0,
		titlesMatched: 0,
		titlesWrong: 0,
		dateRangesMatched: 0,
		dateRangesWrong: 0,
		dateRangesMissing: 0,
		bulletsMatched: 0,
		rolesWithExactBullets: 0,
		bulletsAssignedElsewhere: 0,
		bulletsWithUnresolvedOwner: 0
	};
	const expectedGroups = byCompany(expected);
	const actualGroups = byCompany(actual);
	const ownerByExpected = new Map<ExpectedCvRole, ScoredCvRole>();
	const expectedByOwner = new Map<ScoredCvRole, ExpectedCvRole>();
	const pair = (gold: ExpectedCvRole, owner: ScoredCvRole) => {
		ownerByExpected.set(gold, owner);
		expectedByOwner.set(owner, gold);
	};
	for (const [company, observed] of actualGroups) {
		const gold = expectedGroups.get(company);
		if (!gold) {
			metrics.unexpectedRoles += observed.length;
			continue;
		}
		// For a unique employer, keep the association even if its title is damaged
		// or missing. Otherwise the report would hide the title error.
		if (gold.length === 1 && observed.length === 1) {
			pair(gold[0]!, observed[0]!);
			continue;
		}

		const titles = new Set(gold.map(titleOf).filter(Boolean));
		for (const title of titles) {
			const expectedTitle = gold.filter((row) => titleOf(row) === title);
			const observedTitle = observed.filter((row) => titleOf(row) === title);
			if (expectedTitle.length === 1 && observedTitle.length === 1) {
				pair(expectedTitle[0]!, observedTitle[0]!);
			} else if (observedTitle.length) {
				metrics.ambiguousOwnerRoles += expectedTitle.length;
				metrics.duplicateRoles += Math.max(0, observedTitle.length - expectedTitle.length);
			}
		}
		metrics.unexpectedRoles += observed.filter((row) => {
			const title = titleOf(row);
			return title && !titles.has(title);
		}).length;
	}

	for (const gold of expected) {
		const owner = ownerByExpected.get(gold);
		if (owner) {
			metrics.rolesMatched++;
			if (gold.titleInArtifact && titleOf(owner) === titleOf(gold)) metrics.titlesMatched++;
			else if (titleOf(owner)) metrics.titlesWrong++;

			const start = normalizeCvField(owner.start);
			const end = normalizeCvField(owner.end);
			const expectedStart = normalizeCvField(gold.start);
			const expectedEnd = normalizeCvField(gold.end);
			if (start === expectedStart && end === expectedEnd) metrics.dateRangesMatched++;
			else if ((start && start !== expectedStart) || (end && end !== expectedEnd)) {
				metrics.dateRangesWrong++;
			} else {
				metrics.dateRangesMissing++;
			}

			const expectedBullets = sortedCvBullets(gold.bullets);
			if (
				owner.bullets.length === gold.bullets.length &&
				sortedCvBullets(owner.bullets).every((bullet, i) => bullet === expectedBullets[i])
			) {
				metrics.rolesWithExactBullets++;
			}
		}
		for (const bullet of gold.bullets.map(normalizeCvField)) {
			if (owner?.bullets.some((text) => normalizeCvField(text) === bullet))
				metrics.bulletsMatched++;
			const otherRows = actual.filter(
				(row) => row !== owner && row.bullets.some((text) => normalizeCvField(text) === bullet)
			);
			if (otherRows.some((row) => companyOf(row) !== companyOf(gold) || expectedByOwner.has(row))) {
				metrics.bulletsAssignedElsewhere++;
			}
			if (
				otherRows.some((row) => companyOf(row) === companyOf(gold) && !expectedByOwner.has(row))
			) {
				metrics.bulletsWithUnresolvedOwner++;
			}
		}
	}
	return metrics;
}
