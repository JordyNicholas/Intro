import { describe, expect, it } from 'vitest';
import { createApplication } from '$lib/domain/application';
import { emptyProfile } from '$lib/domain/profile';
import { CURATED_TEMPLATES } from '$lib/domain/template';
import { buildDraftApproval } from '$lib/fit/draft-approval';
import { completeFitReview, getFitReview } from '$lib/fit/review';
import { deriveApplicationJobSpec } from '$lib/job/application-job-spec';
import { buildCvHtml } from './build';
import { applyCvExperiencePlan, cvExperienceOptions } from './experience-plan';

const billing = 'Built the TypeScript billing service.';
const staging = 'Automated staging deployment.';
const reference = 'Documented the team’s incident response.';
const profile = emptyProfile({
	id: 'candidate',
	identity: { fullName: 'Example Candidate', email: 'private@example.com' },
	experience: [
		{
			id: 'billing',
			title: 'Software Engineer',
			company: 'Billing Studio',
			start: '2020-01',
			end: '2024',
			bullets: [reference, staging, billing]
		},
		{
			id: 'research',
			title: 'Analyst',
			company: 'Research Studio',
			start: '2018',
			end: '2020',
			bullets: ['Analyzed survey results.']
		}
	],
	education: [{ id: 'school', school: 'Example University', degree: 'Mathematics', details: [] }]
});

const job = {
	source: 'paste' as const,
	jobTitle: 'Platform Engineer',
	rawText: 'Platform Engineer\nRequired: TypeScript, production deployment, and Kubernetes.',
	keywords: []
};

async function fixture(source = profile) {
	const app = createApplication({
		job,
		outputs: ['cv'],
		fit: true,
		jobSpec: {
			...deriveApplicationJobSpec(job),
			mustHave: ['TypeScript', 'production deployment', 'Kubernetes'],
			keywords: [],
			edited: true
		},
		companyFacts: [
			{
				id: 'employer',
				claim: 'The employer uses Kubernetes.',
				sourceType: 'job_post',
				status: 'approved'
			}
		]
	});
	app.fitReview = {
		decisions: getFitReview(app, source).rows.map(({ item, fingerprint }) => ({
			fingerprint,
			disposition:
				item.status === 'evidenced' ? 'supported' : item.status === 'weak' ? 'partial' : 'gap',
			note: item.status === 'weak' ? 'Staging only.' : undefined
		}))
	};
	app.fitReview = completeFitReview(getFitReview(app, source)) ?? undefined;
	const approval = await buildDraftApproval(app, source);
	if (!approval.ok) throw new Error(approval.code);
	return { app, snapshot: approval.snapshot };
}

describe('Role-bound CV experience plan', () => {
	it('offers only supported experience bullets, not contact, partial evidence, or employer claims', async () => {
		const { snapshot } = await fixture();
		const options = cvExperienceOptions(snapshot);
		expect(options).toEqual([
			{ pick: expect.objectContaining({ roleId: 'billing' }), text: billing }
		]);
		expect(JSON.stringify(options)).not.toMatch(/private@example|staging|Kubernetes/i);
	});

	it('prioritizes a valid bullet without replacing any canonical role, fact, or education', async () => {
		const { app, snapshot } = await fixture();
		const [option] = cvExperienceOptions(snapshot);
		const output = await applyCvExperiencePlan(app, profile, snapshot.receipt, [
			option.pick,
			option.pick
		]);
		expect(output).toEqual({
			profile: {
				...profile,
				experience: [
					{ ...profile.experience[0], bullets: [billing, reference, staging] },
					profile.experience[1]
				]
			},
			accepted: 1
		});
		for (const template of CURATED_TEMPLATES) {
			const html = buildCvHtml({ template, profile: output.profile, job: null });
			expect(html).toContain(`data-template-id="${template.id}"`);
			expect(html.indexOf(billing)).toBeGreaterThanOrEqual(0);
			expect(html.indexOf(billing)).toBeLessThan(html.indexOf(reference));
			expect(html).toContain('2020-01');
			expect(html).toContain('Research Studio');
			expect(html).toContain('Example University');
		}
		expect(profile.experience[0].bullets).toEqual([reference, staging, billing]);
	});

	it('honors selected order within one role and leaves the other role untouched', async () => {
		const second = 'Maintained TypeScript libraries.';
		const source = {
			...profile,
			experience: [
				{ ...profile.experience[0], bullets: [reference, billing, second, staging] },
				profile.experience[1]
			]
		};
		const { app, snapshot } = await fixture(source);
		const options = cvExperienceOptions(snapshot);
		const proposal = [second, billing].map(
			(text) => options.find((option) => option.text === text)!.pick
		);
		const result = await applyCvExperiencePlan(app, source, snapshot.receipt, proposal);
		expect(result.accepted).toBe(2);
		expect(result.profile.experience[0].bullets).toEqual([second, billing, reference, staging]);
		expect(result.profile.experience[1]).toBe(source.experience[1]);
	});

	it('does not move an approved bullet to another role or accept a mismatched evidence revision', async () => {
		const { app, snapshot } = await fixture();
		const [{ pick }] = cvExperienceOptions(snapshot);
		const out = await applyCvExperiencePlan(app, profile, snapshot.receipt, [
			{ ...pick, roleId: 'research' },
			{ ...pick, evidenceRevision: 'unknown-revision' },
			{ ...pick, evidenceId: 'employer' },
			{
				...pick,
				decisionFingerprint: snapshot.decisions.find((d) => d.disposition === 'gap')!.fingerprint
			}
		]);
		expect(out).toEqual({ profile, accepted: 0 });
		expect(out.profile).toBe(profile);
	});

	it('keeps partial evidence as a canonical source bullet without promoting it as a Fit match', async () => {
		const { app, snapshot } = await fixture();
		const partial = snapshot.decisions.find((d) => d.disposition === 'partial')!;
		const evidence = snapshot.candidate.find((ref) => ref.id === partial.supports[0]?.evidenceId)!;
		const output = await applyCvExperiencePlan(app, profile, snapshot.receipt, [
			{
				roleId: 'billing',
				decisionFingerprint: partial.fingerprint,
				evidenceId: evidence.id,
				evidenceRevision: evidence.revision
			}
		]);
		expect(output).toEqual({ profile, accepted: 0 });
		expect(output.profile.experience[0].bullets).toContain(staging);
	});

	it('rejects untyped edits and oversized plans instead of letting the proposer supply prose', async () => {
		const { app, snapshot } = await fixture();
		const [{ pick }] = cvExperienceOptions(snapshot);
		for (const proposed of [
			null,
			'plain text',
			[null],
			[{ ...pick, text: 'Invented evidence' }],
			Array(25).fill(pick)
		]) {
			expect(await applyCvExperiencePlan(app, profile, snapshot.receipt, proposed)).toEqual({
				profile,
				accepted: 0
			});
		}
	});

	it('falls back to current deterministic profile order when role dates change', async () => {
		const { app, snapshot } = await fixture();
		const changed = {
			...profile,
			experience: [{ ...profile.experience[0], start: '2021' }, profile.experience[1]]
		};
		const [{ pick }] = cvExperienceOptions(snapshot);
		expect(await applyCvExperiencePlan(app, changed, snapshot.receipt, [pick])).toEqual({
			profile: changed,
			accepted: 0
		});
	});
});
