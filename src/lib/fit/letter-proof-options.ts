import type { Profile } from '$lib/domain/profile';
import type { LetterTemplate } from '$lib/domain/letter-template';
import type { LetterLang } from '$lib/letter/build';
import { renderExplicitLetterProof } from '$lib/letter/build';
import { recordLetterProofIntent, type LetterProofIntent } from './letter-proof-intent';
import type { DraftApprovalSnapshot } from './draft-approval';

export type LetterProofOption = {
	intent: LetterProofIntent;
	term: string;
	owner: string;
	text: string;
	preview: string | null;
};

export function letterProofOptions(
	snapshot: DraftApprovalSnapshot,
	profile: Profile,
	template: LetterTemplate,
	lang: LetterLang
): LetterProofOption[] {
	const out: LetterProofOption[] = [];
	const seen = new Set<string>();
	for (const decision of snapshot.decisions) {
		if (decision.disposition !== 'partial') continue;
		for (const { evidenceId } of decision.supports) {
			if (seen.has(evidenceId)) continue;
			const ref = snapshot.candidate.find(({ id }) => id === evidenceId);
			if (!ref?.owner) continue;
			const intent = recordLetterProofIntent(snapshot, {
				decisionFingerprint: decision.fingerprint,
				evidenceId,
				evidenceRevision: ref.revision,
				section: ref.section,
				ownerId: ref.owner.id,
				text: ref.text
			});
			if (!intent) continue;
			const role = profile.experience.find(({ id }) => id === ref.owner?.id);
			if (!role) continue;
			out.push({
				intent,
				term: decision.term,
				owner: [role.title, role.company, [role.start, role.end].filter(Boolean).join(' – ')]
					.filter(Boolean)
					.join(' · '),
				text: ref.text,
				preview: renderExplicitLetterProof(profile, ref, template, lang)
			});
			seen.add(evidenceId);
		}
	}
	return out;
}
