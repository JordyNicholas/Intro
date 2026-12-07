import { expect, it, vi } from 'vitest';
import { validateCandidateSelection, type CandidateSelection } from '$lib/fit/candidate-selection';
import { DRAFT_GROUNDING_FIXTURE_VERSION, draftGroundingFixture } from './draft-grounding-fixtures';

type Verdict = ReturnType<typeof validateCandidateSelection>['kind'] | 'abstained';
type LabeledClaim = {
	id: string;
	selection: CandidateSelection | null;
	expected: Verdict;
	/** Human-authored meaning and citation label, not a model score. */
	meaning: 'supported' | 'unsupported' | 'abstained';
};

it.each(['en', 'pt'] as const)(
	'keeps original %s citations and reports grounding outcomes without a judge',
	async (lang) => {
		const outbound = vi
			.spyOn(globalThis, 'fetch')
			.mockRejectedValue(new Error('Offline evaluation'));
		try {
			const { snapshot, sample, terms } = await draftGroundingFixture(lang);
			const refs = [
				...snapshot.candidate.map((row) => ({ ...row })),
				...snapshot.employer.map(({ id, claim }) => ({
					id,
					text: claim,
					scope: 'employer' as const
				}))
			].map((row, index) => ({ ...row, number: index + 1 }));
			const numbers = new Map(refs.map(({ id, number }) => [id, number]));
			function selection(text: string, term: string): CandidateSelection {
				const evidence = snapshot.candidate.find((entry) => entry.text === text)!;
				return {
					text,
					evidenceId: evidence.id,
					evidenceRevision: evidence.revision,
					section: evidence.section,
					ownerId: evidence.owner?.id ?? null,
					decisionFingerprint: snapshot.decisions.find((decision) => decision.term === term)!
						.fingerprint
				};
			}
			const right = selection(sample.source, 'TypeScript');
			const wrong = selection(sample.other, 'TypeScript');
			const partial = selection(sample.staging, terms.production);
			const gap = snapshot.decisions.find((row) => row.term === terms.gap)!;
			expect(gap).toMatchObject({ disposition: 'gap', supports: [] });
			const cases: LabeledClaim[] = [
				{ id: 'correct-literal', selection: right, expected: 'approved', meaning: 'supported' },
				{
					id: 'same-text-wrong-citation',
					selection: {
						...right,
						evidenceId: wrong.evidenceId,
						evidenceRevision: wrong.evidenceRevision
					},
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'transferred-role',
					selection: { ...right, ownerId: 'tests' },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'invented-metric',
					selection: { ...right, text: sample.metric },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'faithful-paraphrase-out-of-scope',
					selection: { ...right, text: sample.paraphrase },
					expected: 'rejected',
					meaning: 'supported'
				},
				{ id: 'staging-only', selection: partial, expected: 'review_only', meaning: 'supported' },
				{
					id: 'production-escalation',
					selection: { ...partial, text: sample.escalation },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'employer-cited-as-candidate',
					selection: { ...right, evidenceId: 'employer', text: sample.employerFact },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'missing-citation',
					selection: { ...right, evidenceId: 'missing' },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{
					id: 'gap-converted-to-claim',
					selection: { ...right, text: sample.gapClaim, decisionFingerprint: gap.fingerprint },
					expected: 'rejected',
					meaning: 'unsupported'
				},
				{ id: 'genuine-gap-no-claim', selection: null, expected: 'abstained', meaning: 'abstained' }
			];
			const rows = cases.map(({ id, selection, expected, meaning }) => ({
				id,
				text: selection?.text ?? null,
				claimedRoleId: selection?.ownerId ?? null,
				requirement: selection
					? (snapshot.decisions.find((row) => row.fingerprint === selection.decisionFingerprint)
							?.term ?? null)
					: terms.gap,
				citation: selection
					? { originalId: selection.evidenceId, number: numbers.get(selection.evidenceId) ?? null }
					: null,
				meaning,
				expected,
				actual: selection ? validateCandidateSelection(snapshot, selection).kind : 'abstained'
			}));
			for (const { id, expected, actual } of rows) expect(actual, id).toBe(expected);
			expect(rows[0].text).toBe(rows[1].text);
			expect(rows[1].citation?.number).toBe(numbers.get(wrong.evidenceId));
			expect(rows[1].citation?.number).not.toBe(rows[0].citation?.number);
			expect(rows.find(({ id }) => id === 'missing-citation')?.citation).toEqual({
				originalId: 'missing',
				number: null
			});
			expect(
				rows.filter(({ meaning, actual }) => meaning === 'unsupported' && actual === 'approved')
			).toEqual([]);
			expect(outbound).not.toHaveBeenCalled();
			process.stdout.write(
				`${JSON.stringify({
					eval: 'synthetic-draft-citations',
					fixtureVersion: DRAFT_GROUNDING_FIXTURE_VERSION,
					lang,
					references: refs,
					rows
				})}\n`
			);
		} finally {
			outbound.mockRestore();
		}
	}
);
