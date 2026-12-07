import { describe, expect, it } from 'vitest';
import { createApplication, type Application } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { buildDraftApproval, sameDraftApproval } from './draft-approval';
import { completeFitReview, getFitReview } from './review';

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
				supports: [expect.objectContaining({ quote: 'deployment' })]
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
