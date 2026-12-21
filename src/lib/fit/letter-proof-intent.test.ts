import { expect, it } from 'vitest';
import { createApplication, type Application } from '$lib/domain/application';
import { emptyProfile, type Profile } from '$lib/domain/profile';
import { cvExperienceOptions } from '$lib/cv/experience-plan';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { validateCandidateSelection, type CandidateSelection } from './candidate-selection';
import { buildDraftApproval } from './draft-approval';
import { resolveLetterProofIntent, recordLetterProofIntent } from './letter-proof-intent';
import { completeFitReview, getFitReview } from './review';

async function approve(app: Application, profile: Profile, note: string) {
	const review = getFitReview(app, profile);
	app.fitReview = {
		decisions: review.rows.map(({ fingerprint, item }) => ({
			fingerprint,
			disposition:
				item.status === 'evidenced' ? 'supported' : item.status === 'weak' ? 'partial' : 'gap',
			note: item.status === 'weak' ? note : undefined
		}))
	};
	app.fitReview = completeFitReview(getFitReview(app, profile)) ?? undefined;
	const approval = await buildDraftApproval(app, profile);
	if (!approval.ok) throw new Error(approval.code);
	return approval.snapshot;
}

it.each([
	{
		lang: 'en' as const,
		term: 'SQL and NoSQL databases',
		source: 'Led a zero-downtime PostgreSQL upgrade with Amazon Aurora.',
		note: 'PostgreSQL only; no NoSQL proof.'
	},
	{
		lang: 'pt' as const,
		term: 'Bancos SQL e NoSQL',
		source: 'Liderou a atualização do banco PostgreSQL no Amazon Aurora, sem downtime.',
		note: 'Apenas PostgreSQL; sem evidência de NoSQL.'
	}
])(
	'recognizes separately reviewed literal letter proof only (%s)',
	async ({ lang, term, source, note }) => {
		const job = {
			source: 'paste' as const,
			jobTitle: lang === 'en' ? 'Platform Engineer' : 'Engenharia de Plataforma',
			rawText: term,
			keywords: []
		};
		const app = createApplication({
			job,
			fit: true,
			lang,
			outputs: ['cv', 'letter'],
			jobSpec: {
				...deriveApplicationJobSpec(job),
				mustHave: [term, 'Terraform'],
				keywords: [],
				edited: true
			}
		});
		const profile = emptyProfile({
			experience: [
				{
					id: 'role',
					title: 'Developer',
					company: 'Example Studio',
					start: '2022',
					bullets: [source]
				}
			]
		});
		const snapshot = await approve(app, profile, note);
		const decision = snapshot.decisions.find((row) => row.term === term)!;
		expect(decision.disposition).toBe('partial');
		const reference = snapshot.candidate.find((row) => row.text === source)!;
		const selection: CandidateSelection = {
			decisionFingerprint: decision.fingerprint,
			evidenceId: reference.id,
			evidenceRevision: reference.revision,
			section: 'experience',
			ownerId: 'role',
			text: source
		};
		expect(resolveLetterProofIntent(snapshot, undefined)).toEqual({ kind: 'rejected' });
		expect(validateCandidateSelection(snapshot, selection)).toEqual({ kind: 'review_only' });
		expect(cvExperienceOptions(snapshot)).toEqual([]);

		expect(
			recordLetterProofIntent(snapshot, {
				...selection,
				text: source + ' Also led NoSQL operations.'
			})
		).toBeNull();
		expect(recordLetterProofIntent(snapshot, { ...selection, ownerId: 'other-role' })).toBeNull();
		const gap = snapshot.decisions.find((row) => row.term === 'Terraform')!;
		expect(
			recordLetterProofIntent(snapshot, { ...selection, decisionFingerprint: gap.fingerprint })
		).toBeNull();

		const intent = recordLetterProofIntent(snapshot, selection);
		expect(intent).not.toBeNull();
		const serialized = JSON.parse(JSON.stringify(intent));
		const before = structuredClone(snapshot);
		expect(resolveLetterProofIntent(snapshot, serialized)).toEqual({
			kind: 'letter-proof',
			reference
		});
		expect(snapshot).toEqual(before);
		expect(validateCandidateSelection(snapshot, selection)).toEqual({ kind: 'review_only' });
		expect(cvExperienceOptions(snapshot)).toEqual([]);

		for (const bad of [
			{ ...serialized, purpose: 'cv-proof' },
			{ ...serialized, ownerId: 'other-role' },
			{ ...serialized, evidenceRevision: 'old' },
			{ ...serialized, decisionFingerprint: gap.fingerprint },
			{ ...serialized, text: 'An invented claim' }
		]) {
			expect(resolveLetterProofIntent(snapshot, bad)).toEqual({ kind: 'rejected' });
		}

		const otherApp = { ...app, id: 'some-other-application' };
		const other = await approve(otherApp, profile, note);
		const updatedNote = await approve({ ...app }, profile, note + ' Scope reviewed again.');
		const moved = structuredClone(profile);
		moved.experience[0]!.id = 'other-role';
		const updatedRole = await approve({ ...app }, moved, note);
		const edited = structuredClone(profile);
		edited.experience[0]!.bullets[0] += ' Revised.';
		const updatedSource = await approve({ ...app }, edited, note);
		for (const stale of [other, updatedNote, updatedRole, updatedSource]) {
			expect(resolveLetterProofIntent(stale, serialized)).toEqual({ kind: 'rejected' });
		}
	}
);
