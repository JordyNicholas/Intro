import { safeParse, strictObject, string, type InferOutput } from 'valibot';
import type { Profile } from '$lib/domain/profile';
import {
	buildDraftApproval,
	sameDraftApproval,
	type DraftApprovalReceipt,
	type DraftApprovalSnapshot
} from '$lib/fit/draft-approval';
import { validateCandidateSelection } from '$lib/fit/candidate-selection';

const MAX_PICKS = 24;
const PickSchema = strictObject({
	roleId: string(),
	decisionFingerprint: string(),
	evidenceId: string(),
	evidenceRevision: string()
});
type ExperiencePick = InferOutput<typeof PickSchema>;

function pickKey({ roleId, decisionFingerprint, evidenceId, evidenceRevision }: ExperiencePick) {
	return JSON.stringify([roleId, decisionFingerprint, evidenceId, evidenceRevision]);
}

/** A bounded menu for an offline plan. The proposer returns IDs, not text or formatting. */
export function cvExperienceOptions(snapshot: DraftApprovalSnapshot) {
	const byId = new Map(snapshot.candidate.map((ref) => [ref.id, ref]));
	const options = new Map<string, { pick: ExperiencePick; text: string }>();
	for (const decision of snapshot.decisions) {
		if (decision.disposition !== 'supported') continue;
		for (const { evidenceId } of decision.supports) {
			const ref = byId.get(evidenceId);
			if (ref?.section !== 'experience' || ref.field !== 'bullets' || !ref.owner) continue;
			const pick = {
				roleId: ref.owner.id,
				decisionFingerprint: decision.fingerprint,
				evidenceId,
				evidenceRevision: ref.revision
			};
			const outcome = validateCandidateSelection(snapshot, {
				...pick,
				section: 'experience',
				ownerId: pick.roleId,
				text: ref.text
			});
			if (outcome.kind !== 'approved') continue;
			options.set(pickKey(pick), { pick, text: outcome.reference.text });
			if (options.size === MAX_PICKS) return [...options.values()];
		}
	}
	return [...options.values()];
}

/**
 * Offline projection for a ranked list of picks. It never adds, drops, rewrites,
 * or moves a bullet across roles. Keep the caller's deterministic profile intact
 * if the plan is stale, empty, or unusable. No runtime rendering is wired here.
 */
export async function applyCvExperiencePlan(
	application: Parameters<typeof buildDraftApproval>[0],
	profile: Profile,
	receipt: DraftApprovalReceipt,
	proposed: unknown
): Promise<{ profile: Profile; accepted: number }> {
	const fallback = { profile, accepted: 0 };
	if (!Array.isArray(proposed) || proposed.length === 0 || proposed.length > MAX_PICKS) {
		return fallback;
	}
	const current = await buildDraftApproval(application, profile);
	if (!current.ok || !sameDraftApproval(receipt, current)) return fallback;

	const options = new Map(
		cvExperienceOptions(current.snapshot).map((row) => [pickKey(row.pick), row])
	);
	const roleRanks = new Map<string, Map<string, number>>();
	for (const candidate of proposed) {
		const parsed = safeParse(PickSchema, candidate);
		if (!parsed.success) continue;
		const option = options.get(pickKey(parsed.output));
		if (!option) continue;
		const roleId = option.pick.roleId;
		const ranks = roleRanks.get(roleId) ?? new Map<string, number>();
		if (!ranks.has(option.text)) ranks.set(option.text, ranks.size);
		roleRanks.set(roleId, ranks);
	}
	let accepted = 0;
	const experience = profile.experience.map((role) => {
		const ranks = roleRanks.get(role.id);
		if (!ranks) return role;
		const rank = (bullet: string) => ranks.get(bullet) ?? Number.MAX_SAFE_INTEGER;
		accepted += new Set(role.bullets.filter((bullet) => ranks.has(bullet))).size;
		return { ...role, bullets: [...role.bullets].sort((a, b) => rank(a) - rank(b)) };
	});
	return accepted ? { profile: { ...profile, experience }, accepted } : fallback;
}

/** Apply the validated order to laid-out source bullets without restoring omitted content. */
export function orderWithinFittedExperience(fitted: Profile, ranked: Profile): Profile {
	const ordered = new Map(
		ranked.experience.map(({ id, bullets }) => [
			id,
			new Map(bullets.map((text, index) => [text, index]))
		])
	);
	return {
		...fitted,
		experience: fitted.experience.map((role) => {
			const ranks = ordered.get(role.id);
			if (!ranks) return role;
			const rank = (text: string) => ranks.get(text) ?? Number.MAX_SAFE_INTEGER;
			return { ...role, bullets: [...role.bullets].sort((a, b) => rank(a) - rank(b)) };
		})
	};
}
