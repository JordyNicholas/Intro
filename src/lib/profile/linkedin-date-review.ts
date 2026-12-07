import type { ExperienceItem, Profile, RawSource } from '$lib/domain/profile';
import { isCurrentDate, readEditableDate } from '$lib/ux/profile-date';
import { mergeProfiles } from './merge';
import type { UploadParser } from './structure-upload';

type DateConflict = {
	field: 'start' | 'end';
	current: { roleId: string; value: string };
	incoming: {
		roleId: string;
		value: string;
		source: Pick<RawSource, 'kind' | 'label' | 'capturedAt'>;
	};
};

function roleKey({ company, title }: ExperienceItem): string | undefined {
	if (!company?.trim() || !title?.trim()) return;
	// Keep the same exact, case-insensitive match policy as the existing merge.
	return JSON.stringify([company.toLowerCase(), title.toLowerCase()]);
}

function indexRoles(roles: ExperienceItem[]) {
	const index = new Map<string, ExperienceItem | null>();
	for (const role of roles) {
		const key = roleKey(role);
		if (key !== undefined) index.set(key, index.has(key) ? null : role);
	}
	return index;
}

function readDate(value: string) {
	const raw = value.normalize('NFC').replace(/\s+/g, ' ').trim();
	if (isCurrentDate(raw)) return 'current';
	const numericMonth = raw.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/);
	return readEditableDate(
		numericMonth ? `${numericMonth[2]}-${numericMonth[1]!.padStart(2, '0')}` : raw
	);
}

function dateDisagrees(current: string, proposed: string) {
	const left = readDate(current);
	const right = readDate(proposed);
	if (!left || !right) return false;
	if (left === 'current' || right === 'current') return left !== right;
	// Only compare precision both inputs actually provide. No invented month or day.
	return (
		left.year !== right.year ||
		(left.month !== undefined && right.month !== undefined && left.month !== right.month) ||
		(left.day !== undefined && right.day !== undefined && left.day !== right.day)
	);
}

/**
 * Build a review preview without changing saved data. Conflict values are separate from the merged Profile, so
 * gathering evidence from that Profile cannot pick up an unresolved alternative.
 */
export function previewLinkedInDateReview(
	reviewed: Profile | null,
	imported: Profile,
	parser: UploadParser
) {
	const profile = mergeProfiles(reviewed, imported);
	const conflicts: DateConflict[] = [];
	const [source] = imported.rawSources;
	if (
		!reviewed ||
		parser !== 'linkedin-pdf' ||
		imported.rawSources.length !== 1 ||
		source?.kind !== 'pdf' ||
		!source.label.startsWith('LinkedIn PDF · ')
	)
		return { profile, conflicts };

	const importedRoles = indexRoles(imported.experience);
	const { kind, label, capturedAt } = source;
	for (const [key, current] of indexRoles(reviewed.experience)) {
		const alternative = importedRoles.get(key);
		if (!current || !alternative) continue;
		for (const field of ['start', 'end'] as const) {
			const value = current[field];
			const proposed = alternative[field];
			if (!value || !proposed || !dateDisagrees(value, proposed)) continue;
			conflicts.push({
				field,
				current: { roleId: current.id, value },
				incoming: { roleId: alternative.id, value: proposed, source: { kind, label, capturedAt } }
			});
		}
	}
	return { profile, conflicts };
}

export type LinkedInDateReview = ReturnType<typeof previewLinkedInDateReview>;
export type LinkedInDateChoice = 'current' | 'linkedin';

/** Don't apply incomplete choices, or choices for rows no longer matching the preview. */
export function resolveLinkedInDateReview(
	{ profile, conflicts }: LinkedInDateReview,
	choices: ReadonlyArray<LinkedInDateChoice | undefined>
): Profile | null {
	if (!conflicts.length || choices.length !== conflicts.length) return null;
	const experience = [...profile.experience];
	for (const [index, conflict] of conflicts.entries()) {
		const choice = choices[index];
		if (choice !== 'current' && choice !== 'linkedin') return null;
		const matches = experience.flatMap((role, roleIndex) =>
			role.id === conflict.current.roleId ? [roleIndex] : []
		);
		const roleIndex = matches[0];
		if (matches.length !== 1 || roleIndex === undefined) return null;
		const role = experience[roleIndex]!;
		if (role[conflict.field] !== conflict.current.value) return null;
		if (choice === 'linkedin') {
			experience[roleIndex] = { ...role, [conflict.field]: conflict.incoming.value };
		}
	}
	return { ...profile, experience };
}
