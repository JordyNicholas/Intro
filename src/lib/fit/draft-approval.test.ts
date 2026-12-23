import { describe, expect, it } from 'vitest';
import { createApplication, type Application } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { contentFingerprint } from '$lib/retrieval/contracts';
import { buildDraftApproval, sameDraftApproval } from './draft-approval';
import { completeFitReview, getFitReview } from './review';

import { validateCandidateSelection, type CandidateSelection } from './candidate-selection';

const posting = {
	source: 'paste' as const,
	jobTitle: 'Platform Engineer',
	rawText: 'Platform Engineer\nRequired: TypeScript, production deployment and Kubernetes.',
	keywords: []
};
const staging = 'Automated staging deployment';
const profile = emptyProfile({
	id: 'candidate',
	identity: { fullName: 'Example Name', email: 'private@example.com' },
	experience: [
		{
			id: 'platform',
			title: 'Engineer',
			company: 'Example Studio',
			start: '2021-01',
			end: '2024',
			bullets: ['Built a TypeScript service', staging, staging]
		}
	],
	skills: ['Unmatched skill'],
	rawSources: [
		{ kind: 'pdf', label: 'LinkedIn PDF', capturedAt: '2026-12-07', excerpt: 'Alternative 2021-02' }
	]
});

function fixture(): Application {
	return {
		...createApplication({
			job: posting,
			outputs: ['cv', 'letter'],
			fit: true,
			jobSpec: {
				...deriveApplicationJobSpec(posting),
				mustHave: ['TypeScript', 'production deployment', 'Kubernetes'],
				keywords: [],
				edited: true
			},
			companyFacts: [
				{
					id: 'known',
					claim: 'The employer operates a freight terminal.',
					sourceType: 'company_site',
					status: 'approved'
				},
				{
					id: 'maybe',
					claim: 'Unreviewed growth number.',
					sourceType: 'job_post',
					status: 'proposed'
				},
				{
					id: 'wrong',
					claim: 'Rejected market figure.',
					sourceType: 'job_post',
					status: 'rejected'
				}
			]
		}),
		companyNotes: 'Unreviewed company notes.',
		cvHtml: '<p>Existing manual edit.</p>'
	};
}

function finish(app = fixture(), source = profile, gapAll = false): Application {
	const state = getFitReview(app, source);
	const decisions = state.rows.map(({ item, fingerprint }) => ({
		fingerprint,
		disposition:
			gapAll || item.status === 'not_found'
				? ('gap' as const)
				: item.status === 'weak'
					? ('partial' as const)
					: ('supported' as const),
		note: !gapAll && item.status === 'weak' ? 'Only for staging.' : undefined
	}));
	const ready = { ...app, fitReview: { decisions } };
	const fitReview = completeFitReview(getFitReview(ready, source));
	if (!fitReview) throw new Error('Fixture must complete Fit');
	return { ...ready, fitReview };
}

async function snapshot(app = finish(), source = profile) {
	const result = await buildDraftApproval(app, source);
	if (!result.ok) throw new Error(result.code);
	return result.snapshot;
}

describe('Draft approval snapshot', () => {
	it('keeps supported, partial, and gap decisions distinct, with literal scoped evidence', async () => {
		const approval = await snapshot();
		expect(approval.receipt.version).toBe(1);
		expect(approval.decisions).toEqual([
			expect.objectContaining({
				term: 'TypeScript',
				disposition: 'supported',
				supports: [expect.objectContaining({ quote: 'TypeScript' })]
			}),
			expect.objectContaining({
				term: 'production deployment',
				disposition: 'partial',
				note: 'Only for staging.',
				supports: [expect.objectContaining({ quote: 'Automated staging deployment' })]
			}),
			expect.objectContaining({ term: 'Kubernetes', disposition: 'gap', supports: [] })
		]);
		expect(approval.candidate).toEqual([
			expect.objectContaining({ scope: 'candidate', text: 'Built a TypeScript service' }),
			expect.objectContaining({
				scope: 'candidate',
				text: staging,
				owner: {
					id: 'platform',
					heading: 'Engineer',
					subheading: 'Example Studio',
					start: '2021-01',
					end: '2024'
				}
			})
		]);
		expect(approval.employer).toEqual([
			expect.objectContaining({ scope: 'employer', id: 'known' })
		]);
		const serialized = JSON.stringify(approval);
		for (const forbidden of [
			'private@example.com',
			'Alternative 2021-02',
			'Unmatched skill',
			'Unreviewed company notes.',
			'Unreviewed growth',
			'Rejected market'
		]) {
			expect(serialized).not.toContain(forbidden);
		}
	});

	it('does not treat an acknowledged gap as positive evidence even when Fit suggests a match', async () => {
		const approval = await snapshot(finish(fixture(), profile, true));
		expect(approval.decisions).toHaveLength(3);
		expect(approval.decisions.every(({ supports }) => !supports.length)).toBe(true);
		expect(approval.candidate).toEqual([]);
	});

	it('refuses incomplete, stale posting, and stale profile inputs without modifying a saved draft', async () => {
		const app = finish();
		const before = await snapshot(app);
		const edited = {
			...profile,
			experience: profile.experience.map((row) => ({ ...row, start: '2021-02' }))
		};
		for (const result of await Promise.all([
			buildDraftApproval(fixture(), profile),
			buildDraftApproval(
				{ ...app, job: { ...posting, rawText: posting.rawText + '\nNew requirement.' } },
				profile
			),
			buildDraftApproval(app, edited)
		])) {
			expect(result).toEqual({ ok: false, code: 'fit_review_required' });
			expect(sameDraftApproval(before.receipt, result)).toBe(false);
		}
		expect(app.cvHtml).toBe('<p>Existing manual edit.</p>');
	});

	it('invalidates an in-flight receipt on approval changes, not on presentation or contact edits', async () => {
		const app = finish();
		const before = await snapshot(app);
		const removed = {
			...app,
			companyFacts: app.companyFacts.map((fact) => ({
				...fact,
				status: fact.id === 'known' ? ('rejected' as const) : fact.status
			}))
		};
		const result = await buildDraftApproval(removed, profile);
		expect(result.ok).toBe(true);
		expect(sameDraftApproval(before.receipt, result)).toBe(false);
		const restyled = { ...app, templateId: 'new-theme' };
		const same = await buildDraftApproval(restyled, {
			...profile,
			identity: { ...profile.identity, email: 'changed@example.com' }
		});
		expect(sameDraftApproval(before.receipt, same)).toBe(true);
		expect(sameDraftApproval({ ...before.receipt, applicationId: 'other' }, same)).toBe(false);
	});

	it('rejects an old receipt when certification qualifiers change even if current Fit still passes', async () => {
		const cert = { id: 'cert', name: 'TypeScript', issuer: 'Example School', issued: '2024' };
		const source = { ...profile, certifications: [cert] };
		const app = finish(fixture(), source);
		const old = await snapshot(app, source);
		const nextSource = { ...source, certifications: [{ ...cert, issued: '2023' }] };
		expect(getFitReview(app, nextSource).complete).toBe(true);
		const next = await buildDraftApproval(app, nextSource);
		expect(next.ok).toBe(true);
		expect(sameDraftApproval(old.receipt, next)).toBe(false);
	});

	it('omits an employer claim whose approval ID is ambiguous', async () => {
		const app = finish();
		const conflicting = { ...app.companyFacts[0]!, status: 'rejected' as const };
		const approval = await snapshot({ ...app, companyFacts: [...app.companyFacts, conflicting] });
		expect(approval.employer).toEqual([]);
		expect(approval.candidate).toHaveLength(2);
	});

	it('fails closed when a reviewed quote maps to ambiguous role IDs', async () => {
		const ambiguous = {
			...profile,
			experience: [...profile.experience, { id: 'platform', title: 'Unrelated role', bullets: [] }]
		};
		const app = finish(fixture(), ambiguous);
		expect(await buildDraftApproval(app, ambiguous)).toEqual({
			ok: false,
			code: 'unresolved_evidence'
		});
	});
});

describe('Literal posting references in live approval', () => {
	it('keeps source classification separate from Fit labels and a real gap', async () => {
		const source = {
			...posting,
			rawText:
				'🚀 Platform Engineer\r\nRequirements:\r\n- Kubernetes\r\nPreferred:\r\n- TypeScript\r\n- Deploy to production'
		};
		const app = finish({
			...fixture(),
			job: source,
			jobSpec: {
				...deriveApplicationJobSpec(source),
				mustHave: ['TypeScript', 'production deployment', 'Kubernetes'],
				keywords: [],
				edited: true
			}
		});
		const approval = await snapshot(app);
		const revision = await contentFingerprint('posting-revision-v1', source.rawText);
		const typed = approval.decisions.find((row) => row.term === 'TypeScript')!;
		expect(typed).toMatchObject({
			origin: 'mustHave',
			disposition: 'supported',
			posting: {
				quote: 'TypeScript',
				priority: 'preferred',
				source: { kind: 'posting', id: app.id, revision }
			}
		});
		const gap = approval.decisions.find((row) => row.term === 'Kubernetes')!;
		expect(gap).toMatchObject({
			disposition: 'gap',
			supports: [],
			posting: { quote: 'Kubernetes', priority: 'required' }
		});
		for (const row of [typed, gap]) {
			const { start, end } = row.posting!.ranges[0]!;
			expect(source.rawText.slice(start, end)).toBe(row.term);
		}
		expect(
			approval.decisions.find((row) => row.term === 'production deployment')!.posting
		).toBeUndefined();
		expect(approval.candidate.every((row) => !row.text.includes('Kubernetes'))).toBe(true);
		expect(approval.employer.map((row) => row.id)).toEqual(['known']);

		const revised = { ...source, rawText: source.rawText.replace('🚀', '🚀🚀') };
		const next = finish({
			...app,
			job: revised,
			jobSpec: { ...app.jobSpec!, sourceHash: deriveApplicationJobSpec(revised).sourceHash }
		});
		const current = await buildDraftApproval(next, profile);
		expect(current.ok).toBe(true);
		if (!current.ok) throw new Error(current.code);
		expect(sameDraftApproval(approval.receipt, current)).toBe(false);
		expect(
			current.snapshot.decisions.find((row) => row.term === 'TypeScript')!.posting!.source.revision
		).not.toBe(revision);
	});

	it('retains the legacy receipt when there are no literal anchors', async () => {
		const app = finish();
		const approval = await snapshot(app);
		expect(approval.decisions.every((row) => row.posting === undefined)).toBe(true);
		const legacy = await contentFingerprint(
			'draft-approval-v1',
			app.id,
			app.job.rawText,
			approval.fitFingerprint,
			approval.decisions.map(({ posting: _posting, ...row }) => row),
			approval.candidate.map(({ id, revision }) => [id, revision]),
			approval.employer
		);
		expect(approval.receipt.fingerprint).toBe(legacy);
	});
});

describe('Literal candidate selections', () => {
	async function choose(term = 'TypeScript') {
		const approval = await snapshot();
		const decision = approval.decisions.find((row) => row.term === term)!;
		const reference = approval.candidate.find(
			(item) => item.id === decision.supports[0]?.evidenceId
		)!;
		const selection: CandidateSelection = {
			decisionFingerprint: decision.fingerprint,
			evidenceId: reference.id,
			evidenceRevision: reference.revision,
			section: reference.section,
			ownerId: reference.owner?.id ?? null,
			text: reference.text
		};
		return { approval, selection, reference };
	}

	it('selects the literal profile passage with the original role and dates', async () => {
		const { approval, selection, reference } = await choose();
		expect(validateCandidateSelection(approval, selection)).toEqual({
			kind: 'approved',
			reference
		});
	});

	it('rejects cross-role and cross-section use even when the text is exact', async () => {
		const { approval, selection } = await choose();
		for (const change of [
			{ ownerId: 'other-role' },
			{ ownerId: null },
			{ section: 'education' as const }
		]) {
			expect(validateCandidateSelection(approval, { ...selection, ...change })).toEqual({
				kind: 'rejected'
			});
		}
	});

	it('rejects invented numbers, dates, proficiency and truncated excerpts', async () => {
		const { approval, selection } = await choose();
		for (const text of [
			'Built a TypeScript service with 99.9% uptime',
			'Built a TypeScript service in 2020',
			'Expert in TypeScript',
			'TypeScript'
		]) {
			expect(validateCandidateSelection(approval, { ...selection, text })).toEqual({
				kind: 'rejected'
			});
		}
	});

	it('requires the current evidence revision, even if only the owner dates changed', async () => {
		const { selection } = await choose();
		const shifted = { ...profile, experience: [{ ...profile.experience[0], start: '2020' }] };
		const current = await snapshot(finish(fixture(), shifted), shifted);
		const candidate = current.candidate.find((item) => item.id === selection.evidenceId)!;
		const decision = current.decisions.find((item) => item.term === 'TypeScript')!;
		expect(
			validateCandidateSelection(current, {
				...selection,
				decisionFingerprint: decision.fingerprint
			})
		).toEqual({ kind: 'rejected' });
		expect(
			validateCandidateSelection(current, {
				...selection,
				decisionFingerprint: decision.fingerprint,
				evidenceRevision: candidate.revision
			})
		).toMatchObject({ kind: 'approved' });
	});

	it('does not substitute approval from another requirement, a gap, or employer scope', async () => {
		const { approval, selection } = await choose();
		for (const decision of approval.decisions.filter((row) => row.term !== 'TypeScript')) {
			expect(
				validateCandidateSelection(approval, {
					...selection,
					decisionFingerprint: decision.fingerprint
				})
			).toEqual({ kind: 'rejected' });
		}
		const employer = approval.employer[0];
		expect(
			validateCandidateSelection(approval, {
				...selection,
				evidenceId: employer.id,
				text: employer.claim
			})
		).toEqual({ kind: 'rejected' });
	});

	it('keeps an exact partial passage review-only without approving production experience', async () => {
		const { approval, selection } = await choose('production deployment');
		expect(validateCandidateSelection(approval, selection)).toEqual({ kind: 'review_only' });
		expect(
			validateCandidateSelection(approval, {
				...selection,
				text: 'Automated production deployment'
			})
		).toEqual({ kind: 'rejected' });
	});
});
